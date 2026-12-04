import { Game } from './game.js';
import { loadSave, clearSave } from './save.js';

const $ = (id) => document.getElementById(id);
const play = $('play'), free = $('free'), newgame = $('newgame'), msg = $('loadmsg');
play.disabled = true; free.disabled = true;

try {
  const game = new Game($('game'));
  window.__game = game;           // hata ayıklama için
  game.run();
  play.disabled = false; free.disabled = false;
  msg.textContent = 'Hazır';
  if (loadSave()) { play.textContent = 'HİKÂYE · DEVAM'; newgame.classList.remove('hidden'); }
  play.addEventListener('click', () => game.begin('story'));
  free.addEventListener('click', () => game.begin('free'));
  newgame.addEventListener('click', () => {
    if (!window.confirm('Kayıtlı ilerleme silinsin ve oyun baştan başlasın mı?')) return;
    clearSave();
    window.location.reload();
  });
  // Sekme kapanırken kaydet
  window.addEventListener('beforeunload', () => { try { game.saveGame(); } catch (e) { /* yoksay */ } });
} catch (err) {
  console.error(err);
  msg.textContent = 'Başlatılamadı: ' + (err && err.message ? err.message : err) + ' (WebGL açık mı?)';
}
