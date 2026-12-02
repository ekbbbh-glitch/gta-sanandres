import { Game } from './game.js';

const play = document.getElementById('play');
const msg = document.getElementById('loadmsg');
play.disabled = true;

try {
  const game = new Game(document.getElementById('game'));
  window.__game = game;           // hata ayıklama için
  game.run();
  play.disabled = false;
  msg.textContent = 'Hazır';
  play.addEventListener('click', () => game.begin());
} catch (err) {
  console.error(err);
  msg.textContent = 'Başlatılamadı: ' + (err && err.message ? err.message : err) + ' (WebGL açık mı?)';
}
