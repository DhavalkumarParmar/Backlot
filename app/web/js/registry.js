import home from './tools/home.js';
import outliers from './tools/outliers.js';
import keywords from './tools/keywords.js';
import audit from './tools/audit.js';
import compare from './tools/compare.js';
import video from './tools/video.js';
import comments from './tools/comments.js';
import watchlist from './tools/watchlist.js';
import extract from './tools/extract.js';
import titles from './tools/titles.js';
import thumbnails from './tools/thumbnails.js';
import maker from './tools/maker.js';
import script from './tools/script.js';
import hooks from './tools/hooks.js';
import description from './tools/description.js';
import captions from './tools/captions.js';
import planner from './tools/planner.js';
import studio from './tools/studio.js';
import abtest from './tools/abtest.js';
import money from './tools/money.js';
import goals from './tools/goals.js';
import settings from './tools/settings.js';

export const GROUPS = [{ id: 'research', name: 'Research' }, { id: 'create', name: 'Create' }, { id: 'grow', name: 'Plan and grow' }];
export const TOOLS = [
  { id: 'home', name: 'Home', icon: 'home', text: '', render: home },
  { id: 'outliers', group: 'research', name: 'Outliers', icon: 'rocket', text: 'Videos that beat their channel\'s usual', words: 'viral breakout ideas topic', render: outliers },
  { id: 'keywords', group: 'research', name: 'Keywords', icon: 'key', text: 'What people search, scored for demand', words: 'seo search autocomplete', render: keywords },
  { id: 'audit', group: 'research', name: 'Channel audit', icon: 'pulse', text: 'What works on any channel, and when', words: 'analyze channel analytics competitor', render: audit },
  { id: 'compare', group: 'research', name: 'Compare channels', icon: 'columns', text: 'Up to five channels side by side', words: 'competitor versus benchmark', render: compare },
  { id: 'video', group: 'research', name: 'Video X-ray', icon: 'eye', text: 'One video against its channel', words: 'tags description thumbnail analyze', render: video },
  { id: 'comments', group: 'research', name: 'Comment miner', icon: 'chat', text: 'Viewer questions turned into ideas', words: 'questions requests audience', render: comments },
  { id: 'watchlist', group: 'research', name: 'Watchlist', icon: 'flag', text: 'New breakouts from channels you follow', words: 'track monitor competitors', render: watchlist },
  { id: 'extract', group: 'research', name: 'Channel videos', icon: 'list', text: 'Every video as a table you can export', words: 'csv excel export list links extractor', render: extract },
  { id: 'titles', group: 'create', name: 'Title lab', icon: 'type', text: 'Check, compare and preview titles', words: 'headline formulas', render: titles },
  { id: 'thumbnails', group: 'create', name: 'Thumbnail lab', icon: 'image', text: 'See thumbnails at real size, in a real feed', words: 'preview test ctr', render: thumbnails },
  { id: 'maker', group: 'create', name: 'Thumbnail maker', icon: 'spark', text: 'Design a thumbnail and save it as PNG', words: 'design editor canvas', render: maker },
  { id: 'script', group: 'create', name: 'Script studio', icon: 'pen', text: 'Write, time and rehearse with a teleprompter', words: 'teleprompter writing retention', render: script },
  { id: 'hooks', group: 'create', name: 'Hook library', icon: 'bolt', text: 'Opening lines that earn the next minute', words: 'intro first seconds hinglish', render: hooks },
  { id: 'description', group: 'create', name: 'Description builder', icon: 'text', text: 'Description, chapters, tags and links', words: 'chapters tags hashtags utm seo', render: description },
  { id: 'captions', group: 'create', name: 'Caption tools', icon: 'cc', text: 'Fix, shift and convert SRT and VTT', words: 'subtitles srt vtt transcript', render: captions },
  { id: 'planner', group: 'grow', name: 'Planner', icon: 'board', text: 'Ideas to published, on a board or calendar', words: 'kanban calendar schedule ideas', render: planner },
  { id: 'studio', group: 'grow', name: 'Studio check-up', icon: 'chart', text: 'Find which of your videos to fix first', words: 'analytics ctr retention csv', render: studio },
  { id: 'abtest', group: 'grow', name: 'A/B calculator', icon: 'ab', text: 'Was the new thumbnail really better?', words: 'test significance split', render: abtest },
  { id: 'money', group: 'grow', name: 'Earnings and rates', icon: 'money', text: 'Ad revenue and sponsorship estimates', words: 'rpm cpm sponsor revenue rate card', render: money },
  { id: 'goals', group: 'grow', name: 'Goals', icon: 'flag', text: 'When you\'ll reach monetization', words: 'subscribers partner program ypp watch hours', render: goals },
  { id: 'settings', name: 'Settings', icon: 'gear', text: 'API key, defaults, backup', words: 'backup restore key theme', render: settings },
];
