// Choose a bot: roster by tier with Elo, style and bio; time control and color; your bot rating
import { h, icon, avatarEl, tcLabel } from '../ui.js?v=202612232019';
import { BOTS, TIERS, customBot } from '../bots.js?v=202612232019';
import { botRating, currentBotGame } from '../store.js?v=202612232019';
import { isProvisional } from '../elo.js?v=202612232019';
import { rankBadge } from '../ranks.js?v=202612232019';

export const TIME_CONTROLS = [[0, 0], [60, 0], [180, 2], [300, 0], [600, 0], [900, 10], [1800, 0]];
const STYLE_NAMES = { aggressive: 'Aggressive', tactical: 'Tactical', solid: 'Solid', positional: 'Positional', chaotic: 'Chaotic', casual: 'Casual' };

let choice = { bot: null, tc: [0, 0], color: 'random', customElo: 1200, rated: true };

export function render(root) {
  const resume = currentBotGame.get();
  const wanted = new URLSearchParams(location.hash.split('?')[1] || '').get('bot');
  if (wanted && BOTS.some((b) => b.id === wanted)) choice.bot = wanted;
  if (!choice.bot) {
    // Start with the bot closest to your rating
    choice.bot = BOTS.reduce((a, b) => (Math.abs(b.elo - botRating.rating) < Math.abs(a.elo - botRating.rating) ? b : a)).id;
  }
  const r = botRating;
  root.append(h('div.page-head',
    h('div', h('h1', 'Play against bots'), h('p', 'Beat bots near your level to raise your bot rating. Using undo or hints makes a game casual.')),
    h('div.row',
      h('div.rating-chip', h('span', 'BOT RATING'), h('b', r.rating + (isProvisional(r.games, 10) ? '?' : '')), rankBadge(r.rating, { size: 'sm' })),
      h('div.rating-chip', h('span', 'RECORD'), h('b', `${r.wins}/${r.draws}/${r.losses}`)))));

  if (resume && !resume.over) {
    const b = resume.bot;
    root.append(h('div.notice', { style: { marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '12px' } },
      h('span', `You have an unfinished game against ${b.name} (${b.elo}).`), h('span.spacer'),
      h('a.btn.sm.primary', { href: '#/play/game' }, 'Resume')));
  }

  const layout = h('div.game');
  const left = h('div.stack', { style: { gap: '22px' } });
  const panel = h('div.side-panel');
  layout.append(left, panel);
  root.append(layout);

  const cards = {};
  for (const tier of TIERS) {
    const bots = BOTS.filter((b) => b.tier === tier);
    left.append(h('div', h('div.row', { style: { marginBottom: '10px' } }, h('h3', tier),
      h('span.faint', `${bots[0].elo}${bots.length > 1 ? '–' + bots[bots.length - 1].elo : ''} Elo`)),
      h('div.bot-grid', bots.map((b) => {
        const near = Math.abs(b.elo - r.rating) <= 150;
        const card = h('button.bot-card', { onclick: () => pick(b.id) },
          h('div.bot-face', { style: { background: b.avatar.split(':')[1] } }, h('img', { src: `pieces/cburnett/${b.avatar.split(':')[0]}.svg`, alt: '' })),
          h('span.elo', b.elo, h('br'), rankBadge(b.elo, { size: 'sm' })),
          h('h3', b.name),
          h('div.row', { style: { gap: '6px', marginTop: '4px' } }, h('span.pill', STYLE_NAMES[b.style]), near ? h('span.pill.accent', 'Good match') : null),
          h('p', b.bio));
        cards[b.id] = card;
        return card;
      }))));
  }
  // Custom strength
  const slider = h('input', { type: 'range', min: 300, max: 3000, step: 50, value: choice.customElo, style: { width: '100%' } });
  const sliderVal = h('b', choice.customElo);
  slider.oninput = () => { choice.customElo = Number(slider.value); sliderVal.textContent = slider.value; pick('custom'); };
  const custom = h('button.bot-card', { onclick: () => pick('custom') },
    h('div.bot-face', { style: { background: '#5b6478' } }, h('img', { src: 'pieces/cburnett/wN.svg', alt: '' })),
    h('h3', 'Custom bot'), h('p', 'Set any strength from 300 to 3000.'),
    h('div.row', { style: { marginTop: '8px' } }, slider, sliderVal));
  cards.custom = custom;
  left.append(h('div', h('h3', { style: { marginBottom: '10px' } }, 'Custom'), h('div.bot-grid', custom)));

  function pick(id, user = true) {
    choice.bot = id;
    for (const [k, c] of Object.entries(cards)) c.classList.toggle('on', k === id);
    renderPanel();
    // on narrow screens the panel sits under the list: bring it into view
    if (user && id !== 'custom' && window.innerWidth <= 1100) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderPanel() {
    const bot = choice.bot === 'custom' ? customBot(choice.customElo) : BOTS.find((b) => b.id === choice.bot);
    const diff = bot.elo - r.rating;
    const hint = diff > 300 ? 'A big challenge: a win would be a huge rating jump.' : diff < -300 ? 'An easy opponent: wins give very few points.' : 'A fair match for your rating.';
    panel.innerHTML = '';
    panel.append(h('div.card',
      h('div.row', avatarEl(bot.avatar, 'lg'), h('div',
        h('h2', bot.name), h('div.row', { style: { marginTop: '4px' } }, h('span.pill.accent', bot.elo + ' Elo'), h('span.pill', bot.tier)))),
      h('p.muted', { style: { margin: '12px 0' } }, bot.bio),
      h('div.notice', hint),
      h('h3', { style: { margin: '16px 0 8px' } }, 'Time control'),
      h('div.tc-grid', TIME_CONTROLS.map(([b, i]) => h('button.tc' + (choice.tc[0] === b && choice.tc[1] === i ? '.on' : ''), {
        onclick: () => { choice.tc = [b, i]; renderPanel(); },
      }, tcLabel(b, i), h('small', b ? (b < 180 ? 'Bullet' : b < 600 ? 'Blitz' : 'Rapid') : 'No clock')))),
      h('h3', { style: { margin: '16px 0 8px' } }, 'Play as'),
      h('div.seg', ['white', 'random', 'black'].map((c) => h('button' + (choice.color === c ? '.on' : ''), {
        onclick: () => { choice.color = c; renderPanel(); },
      }, c[0].toUpperCase() + c.slice(1)))),
      h('h3', { style: { margin: '16px 0 8px' } }, 'Mode'),
      h('div.seg', [[true, 'Rated'], [false, 'Casual']].map(([v, l]) => h('button' + (choice.rated === v ? '.on' : ''), {
        onclick: () => { choice.rated = v; renderPanel(); },
      }, l))),
      h('p.faint', { style: { marginTop: '6px', fontSize: '12.5px' } }, choice.rated ? 'The result changes your bot rating.' : 'Just for fun — your bot rating stays the same.'),
      h('button.btn.primary.lg.block', { style: { marginTop: '18px' }, onclick: () => start(bot) }, icon('bolt'), 'Play ' + bot.name)));
  }

  function start(bot) {
    const color = choice.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : choice.color[0];
    currentBotGame.set({
      bot, color, base: choice.tc[0], inc: choice.tc[1], moves: [], clocks: { w: choice.tc[0] * 1000, b: choice.tc[0] * 1000 },
      rated: choice.rated, chosenRated: choice.rated, started: Date.now(), over: false,
    });
    location.hash = '#/play/game';
  }

  pick(choice.bot, false);
}
