"""Server tests. Run:  .venv/bin/python -m unittest discover tests"""
import json
import os
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "app")]
import fake_youtube as fake  # noqa: E402

API = fake.start()
os.environ["YT_API_BASE"] = f"http://127.0.0.1:{API.server_address[1]}/"
os.environ["YT_TOOLKIT_DATA"] = tempfile.mkdtemp()

import datasets  # noqa: E402
import keywords  # noqa: E402
import outliers  # noqa: E402
import server  # noqa: E402
import workspace  # noqa: E402
import ytapi  # noqa: E402

KEY = "AIza" + "x" * 35
quiet = lambda *a: None


class Base(unittest.TestCase):
    def setUp(self):
        ytapi.save_settings({"api_key": KEY, "daily_searches": 100, "daily_quota": 10000})
        ytapi.STORE.clear_cache()
        with ytapi.STORE.lock:
            ytapi.STORE.db.execute("DELETE FROM usage")
        fake.CALLS.clear()

    def used(self):
        q = ytapi.quota_status()
        return q["searches"]["used"], q["units"]["used"]


class Quota(Base):
    def test_searches_and_units_are_counted_apart(self):
        ytapi.search("tents")
        ytapi.videos(list(fake.VIDS)[:60])
        self.assertEqual(self.used(), (1, 2))

    def test_cached_answers_are_free(self):
        ytapi.search("tents")
        ytapi.search("tents")
        self.assertEqual(self.used(), (1, 0))

    def test_running_out_of_searches_leaves_units_usable(self):
        with self.assertRaises(ytapi.ApiError):
            ytapi.search("quota")
        q = ytapi.quota_status()
        self.assertEqual((q["searches"]["left"], q["units"]["left"]), (0, 10000))
        self.assertTrue(ytapi.videos(["a00________"]))
        with self.assertRaisesRegex(ytapi.ApiError, "searches are used up"):
            ytapi.search("tents")

    def test_old_answers_are_deleted_after_30_days(self):
        ytapi.STORE.put("old", 1)
        with ytapi.STORE.lock:
            ytapi.STORE.db.execute("UPDATE cache SET ts=? WHERE key='old'", (time.time() - 31 * 86400,))
            ytapi.STORE.db.commit()
        s = ytapi.Store()
        self.assertEqual(s.db.execute("SELECT count(*) FROM cache WHERE key='old'").fetchone()[0], 0)
        s.db.close()


class Research(Base):
    def test_channel_dataset(self):
        d = datasets.channel("@alpha", 60, quiet)
        self.assertEqual((d["channel"]["title"], len(d["videos"]), d["approx"]), ("Alpha", 60, False))
        self.assertEqual({v["format"] for v in d["videos"]}, {"long", "short"})

    def test_unknown_handle(self):
        with self.assertRaisesRegex(ValueError, "not found"):
            datasets.channel("@nobody", 60, quiet)

    def test_topic_outliers_score_against_own_channel(self):
        r = outliers.find("tents", window_days=60, pages=2, log=quiet)
        hits = [v for v in r["videos"] if v["outlier"] > 5]
        self.assertEqual({v["id"][:3] for v in hits}, {"a05", "b05", "c05"})
        for v in hits:
            self.assertAlmostEqual(v["outlier"], 10, delta=0.3)
            self.assertEqual(v["confidence"], "high")
        self.assertEqual(self.used()[0], 2)

    def test_missing_shorts_shelf_falls_back_to_all_uploads(self):
        self.assertEqual(len(outliers.list_tab("UC" + "c" * 22, "short")), 80)

    def test_format_filters(self):
        for want in ("short", "long"):
            r = outliers.find("tents", window_days=60, duration=want, log=quiet)
            self.assertEqual({v["format"] for v in r["videos"]}, {want})

    def test_keyword_score(self):
        a = keywords.analyze("tents", log=quiet)
        self.assertTrue(0 <= a["opportunity"] <= 100 and a["videos"])
        self.assertEqual(self.used()[0], 1)

    def test_comments_have_no_names(self):
        r = datasets.comments("https://youtu.be/a05________", 300, log=quiet)
        self.assertEqual(len(r["comments"]), 230)
        self.assertNotIn("Someone", json.dumps(r))

    def test_comments_turned_off(self):
        with self.assertRaisesRegex(ytapi.ApiError, "turned off"):
            datasets.comments("b05________", log=quiet)

    def test_video_links(self):
        for t in ("a05________", "https://youtu.be/a05________?si=x", "https://www.youtube.com/watch?app=x&v=a05________&t=4",
                  "youtube.com/shorts/a05________", "https://www.youtube.com/live/a05________"):
            self.assertEqual(datasets.video_id(t), "a05________")
        for t in ("", "hello", "https://youtube.com/@alpha"):
            with self.assertRaises(ValueError):
                datasets.video_id(t)


class Workspace(unittest.TestCase):
    def test_round_trip_backup_and_damage(self):
        workspace.write("ideas", [{"title": "हिंदी"}])
        workspace.write("scripts", [])
        self.assertEqual(workspace.read()["ideas"][0]["title"], "हिंदी")
        self.assertTrue(list(workspace.BACKUPS.glob("*.json")))
        workspace.FILE.write_text("{broken")
        self.assertIn("ideas", workspace.read())
        workspace.write("goals", {})
        self.assertIn("ideas", workspace.read())
        self.assertEqual(workspace.FILE.with_name("workspace-damaged.json").read_text(), "{broken")

    def test_bad_name(self):
        with self.assertRaises(ValueError):
            workspace.write("../x", 1)


class Http(Base):
    @classmethod
    def setUpClass(cls):
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        server.PORT = cls.srv.server_address[1]
        Thread(target=cls.srv.serve_forever, daemon=True).start()

    def req(self, path, body=None, method=None, **headers):
        r = urllib.request.Request(f"http://127.0.0.1:{server.PORT}{path}", method=method, headers=headers,
                                   data=None if body is None else json.dumps(body).encode())
        try:
            with urllib.request.urlopen(r) as x:
                return x.status, x.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()

    def test_other_sites_are_refused(self):
        self.assertEqual(self.req("/api/quota", Host="evil.example")[0], 403)
        self.assertEqual(self.req("/api/jobs", {}, Origin="https://evil.example")[0], 403)
        self.assertEqual(self.req("/api/workspace/ideas", {"value": 1}, "PUT", Origin="null")[0], 403)

    def test_only_web_files_are_served(self):
        self.assertEqual(self.req("/")[0], 200)
        for p in ("/../server.py", "/%2e%2e/server.py", "/js/%2e%2e/%2e%2e/ytapi.py", "/js"):
            self.assertEqual(self.req(p)[0], 404)

    def test_the_key_never_leaves_the_server(self):
        for p in ("/api/settings", "/api/quota", "/api/workspace"):
            self.assertNotIn(KEY.encode(), self.req(p)[1])

    def test_a_bad_key_does_not_replace_a_good_one(self):
        code, body = self.req("/api/settings", {"api_key": "bad" + "x" * 36})
        self.assertEqual(code, 400)
        self.assertIn(b"rejected", body)
        self.assertEqual(ytapi.load_settings()["api_key"], KEY)

    def test_job(self):
        _, b = self.req("/api/jobs", {"kind": "channel", "params": {"channel": "@beta", "limit": 20}})
        for _ in range(100):
            j = json.loads(self.req("/api/jobs/" + json.loads(b)["id"])[1])
            if j["stage"] != "running":
                break
            time.sleep(0.05)
        self.assertEqual((j["stage"], len(j["result"]["videos"])), ("done", 20))

    def test_exports(self):
        body = {"name": "नमूना", "columns": [["a", "A"]], "rows": [{"a": "=1+1"}, {"a": "é"}]}
        self.assertEqual(self.req("/api/export", {**body, "format": "xlsx"})[1][:2], b"PK")
        self.assertIn("'=1+1", self.req("/api/export", body)[1].decode("utf-8-sig"))

    def test_bad_input(self):
        self.assertEqual(self.req("/api/jobs", {"kind": "nope"})[0], 400)
        self.assertEqual(self.req("/api/jobs", [])[0], 400)
        self.assertEqual(self.req("/api/export", {"rows": 5})[0], 400)


if __name__ == "__main__":
    unittest.main()
