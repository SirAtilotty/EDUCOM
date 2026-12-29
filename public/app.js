'use strict';
// Sunucudan gelen metin her zaman textContent ile yazılır, HTML olarak yorumlanmaz.
const $ = (id) => document.getElementById(id);
const PAGE = 50;
const MAX_SIDE = 1600;
const MAX_FILE = 10 * 1024 * 1024; // sunucudaki sınırla aynı
const RUN_GAP = 5 * 60 * 1000; // aynı kişinin bu süre içindeki mesajları tek grup görünür
const LETTERS = 'ABCDE';
const QUIZ_SIZE = 20; // bir oturumda en fazla bu kadar soru sorulur
// Ders adı önerileri; öğretmen listede olmayan bir dersi de yazabilir.
const SUBJECTS = [
  'Matematik', 'Fizik', 'Kimya', 'Biyoloji', 'Türk Dili ve Edebiyatı', 'Tarih',
  'T.C. İnkılap Tarihi ve Atatürkçülük', 'Coğrafya', 'İngilizce', 'Almanca', 'Felsefe',
  'Din Kültürü ve Ahlak Bilgisi', 'Beden Eğitimi', 'Görsel Sanatlar', 'Müzik', 'Bilişim Teknolojileri',
];

let me = null;
let convos = [];
let current = null;
let events = null;
let replyTo = null;
let tab = 'chats';
const typing = new Map(); // "sohbet:kişi" -> { convoId, name, kind, timer }

async function api(url, options = {}) {
  const init = { method: options.method || 'GET', headers: {} };
  // Yanıtsız kalan istek formu sonsuza dek kilitlemesin; dosya yüklemesi uzun sürebilir, ona sınır yok.
  if (!options.body) init.signal = AbortSignal.timeout(20000);
  if (options.json !== undefined) {
    init.body = JSON.stringify(options.json);
    init.headers['Content-Type'] = 'application/json';
  } else if (options.body) {
    init.body = options.body;
  }
  let res;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error(t('networkError'));
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && me) showAuth();
  if (!res.ok) throw new Error(t(`err.${data.error || 'serverError'}`));
  return data;
}

// Yanıt gelmeden ikinci dokunuş aynı şeyi iki kez göndermesin.
function onSubmit(form, handler) {
  let busy = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    try {
      await handler(e);
    } finally {
      busy = false;
    }
  });
}

function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

function icon(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(NS, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

// Herkesin kendi rengi olur; renk kimliğe bağlı, isim değişse de aynı kalır.
const hue = (id) => `hue${id % 8}`;
function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]).join('').toLocaleUpperCase(locale());
}
function avatar(name, id, group = false) {
  return h('span', { className: `avatar ${group ? 'hue-group' : hue(id)}`, textContent: initials(name), ariaHidden: 'true' });
}

// Her dersin tek bir rengi ve simgesi var; ödevde, tekrarda ve notlarda aynı görünür. Renkler style.css'de (.s-...).
const SUBJECT_LOOKS = [[/edebiyat|türk dili/, 'edebiyat'], [/matematik|geometri/, 'matematik'], [/fizik/, 'fizik'], [/kimya/, 'kimya'], [/biyoloji/, 'biyoloji'],
  [/inkılap/, 'inkilap'], [/tarih/, 'tarih'], [/coğrafya/, 'cografya'], [/ingilizce|almanca|fransızca|yabancı dil/, 'dil']];
function subjectTile(subject) {
  const name = subject.toLocaleLowerCase('tr');
  const key = SUBJECT_LOOKS.find(([pattern]) => pattern.test(name))?.[1] || 'genel';
  return h('span', { className: `subject-tile s-${key}`, ariaHidden: 'true' }, icon(`s-${key}`));
}
// Dilimli çubuk: her dilim bir ünite, bir soru ya da bir seviye. Süs değil ama yanında hep yazısı da olur.
const segments = (states) => h('span', { className: 'segments', ariaHidden: 'true' }, ...states.map((state) => h('i', { className: state })));

const formError = (form, text) => { form.querySelector('.error').textContent = text; };
const isVoice = (file) => /\.(webm|ogg|m4a)$/.test(file);
const isDoc = (file) => /\.(pdf|docx?|xlsx?|pptx?)$/.test(file);
// Belgede mesaj metni dosyanın adıdır.
const snippet = (body, image) => (!image || isDoc(image) ? body : t(isVoice(image) ? 'voice' : 'photo'));
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const clock = (at) => new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
const isTeacher = () => me?.role === 'teacher';
// Öğrenciler sınıf grubunu yalnızca okur.
// Öğrenci sınıf grubuna ve başka öğrencinin olduğu sohbete yazamaz (sunucu da reddeder).
const readOnly = (convo) => Boolean(convo) && !isTeacher()
  && (Boolean(convo.classId) || convo.members.some((m) => m.role === 'student' && m.id !== me.id));
const deleteButton = (onclick) => h('button', { type: 'button', className: 'icon-button', title: t('delete'), ariaLabel: t('delete'), onclick }, icon('trash'));

function dayLabel(at) {
  if (sameDay(at, Date.now())) return t('today');
  if (sameDay(at, Date.now() - 864e5)) return t('yesterday');
  const date = new Date(at);
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric';
  return date.toLocaleDateString(locale(), { day: 'numeric', month: 'long', year });
}

// Teslim tarihleri "2025-11-14" biçimindedir ve telefonun kendi saatine göre okunur.
const localDate = (iso) => new Date(`${iso}T00:00`);
const dateLabel = (iso) => localDate(iso).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
const todayIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
function daysUntil(iso) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((localDate(iso) - today) / 864e5);
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// ---- Giriş
function showAuth() {
  switchDraft(null);
  drafts.clear();
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  me = null;
  current = null;
  if (events) events.close();
  events = null;
  document.body.classList.remove('teacher', 'admin');
  admin = null;
  // Aynı telefonda başka hesap açılırsa önceki kişinin yarım kalan soru oturumu kalmasın.
  quiz = null;
  run = null;
  openSubject = null;
  showQuizPanel('home');
  $('app').hidden = true;
  $('auth').hidden = false;
  const invite = /^#invite=(.+)$/.exec(location.hash);
  if (invite) $('register-form').elements.invite.value = invite[1];
  $('login-form').hidden = Boolean(invite);
  $('register-form').hidden = !invite;
}

async function showApp(user) {
  me = user;
  if (location.hash) history.replaceState(null, '', location.pathname);
  document.body.classList.toggle('teacher', isTeacher());
  document.body.classList.toggle('admin', me.admin);
  $('auth').hidden = true;
  $('app').hidden = false;
  $('login-form').reset();
  $('register-form').reset();
  renderMe();
  closeChat();
  showTab('chats');
  await loadConvos();
  connect();
  setupPush();
}

function renderMe() {
  $('open-profile').replaceChildren(avatar(me.name, me.id), h('span', { textContent: me.name }));
}

function authSubmit(form, url) {
  onSubmit(form, async () => {
    formError(form, '');
    try {
      await showApp(await api(url, { method: 'POST', json: Object.fromEntries(new FormData(form)) }));
    } catch (err) {
      formError(form, err.message);
    }
  });
}
authSubmit($('login-form'), '/api/login');
authSubmit($('register-form'), '/api/register');

function toggleAuth(showRegister) {
  $('login-form').hidden = showRegister;
  $('register-form').hidden = !showRegister;
}
$('show-register').onclick = () => toggleAuth(true);
$('show-login').onclick = () => toggleAuth(false);
// Giriş ekranı açıkken kayıt linki aynı sekmede açılırsa sayfa yenilenmez.
addEventListener('hashchange', () => { if (!me) showAuth(); });

// ---- Sekmeler: sohbetler, ödevler, yazılı hazırlık, gelişim notları
const PAGE_TITLES = { chats: 'tabChats', homework: 'tabHomework', quiz: 'tabQuiz', notes: 'progressNotes', admin: 'adminPanel' };
function showTab(name) {
  tab = name;
  $('page-title').dataset.i18n = PAGE_TITLES[name];
  $('page-title').textContent = t(PAGE_TITLES[name]);
  for (const button of document.querySelectorAll('.tabs button, #open-admin')) {
    if ((button.dataset.tab || 'admin') === name) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  for (const view of ['chats', 'homework', 'quiz', 'notes', 'admin']) $(`view-${view}`).hidden = view !== name;
  // Diğer sekmeler geniş ekranda tüm genişliği kullanır; açık sohbet arkada okunmuş sayılmasın diye kapanır.
  $('app').classList.toggle('wide', name !== 'chats');
  $('open-new').hidden = name !== 'chats';
  $('new-homework').hidden = name !== 'homework';
  $('new-note').hidden = name !== 'notes';
  showPanelChrome();
  if (name !== 'chats' && current) closeChat();
  pushDepth();
  if (name === 'homework') loadHomework();
  if (name === 'quiz' && !run) loadQuiz();
  if (name === 'notes') loadNotes();
  if (name === 'admin') loadAdmin();
}
// Yönetim paneli alt sekmelerde değil üst çubuktadır; yalnızca yönetici görür.
$('open-admin').onclick = () => showTab('admin');
for (const button of document.querySelectorAll('.tabs button')) button.onclick = () => showTab(button.dataset.tab);

// ---- Canlı akış
function connect() {
  events = new EventSource('/api/events');
  // Her bağlantıda çekilir: kopukken gelenler kaçmasın.
  events.onopen = () => resync().catch(() => {});
  events.onmessage = (e) => {
    const event = JSON.parse(e.data);
    if (event.type === 'typing') return onTyping(event);
    if (event.type === 'read') return onRead(event);
    if (event.type === 'homework') return tab === 'homework' && loadHomework();
    if (event.type === 'note') return tab === 'notes' && loadNotes();
    if (event.type === 'deleted' && event.convoId === current) removeMessage(event.id);
    if (event.type === 'message') {
      const m = event.message;
      stopTyping(m.convoId, m.userId);
      // Bildirim izni varsa arka planda sesi telefonun bildirimi çalar; iki kez çalmasın.
      if (m.userId !== me.id && (!document.hidden || !pushSupported || Notification.permission !== 'granted')) playSound();
      if (m.convoId === current) {
        addMessage(m);
        markRead();
      }
    }
    loadConvos().then(() => {
      // Grup adı, üyeler değişmiş ya da bu cihazdan başka yerde gruptan çıkılmış olabilir.
      if (event.type === 'convo' && current) {
        if (convos.some((c) => c.id === current)) renderHeader();
        else closeChat();
      }
    }, () => {});
  };
  events.onerror = () => {
    // Tarayıcı kopmalarda kendisi yeniden dener, ama 401/502 gibi yanıtlarda vazgeçer.
    if (events.readyState === EventSource.CLOSED) setTimeout(reconnect, 5000);
  };
}

function reconnect() {
  if (!me) return;
  // Oturum bittiyse api() giriş ekranını açar ve me boşalır; sunucu yoksa denemeye devam edilir.
  api('/api/me').then(connect, () => setTimeout(reconnect, 5000));
}

async function resync() {
  await loadConvos();
  if (current) await openConvo(current);
  if (tab === 'homework') loadHomework();
  if (tab === 'notes') loadNotes();
}

// ---- Yazıyor / ses kaydediyor
function onTyping(event) {
  if (event.userId === me.id) return;
  const key = `${event.convoId}:${event.userId}`;
  clearTimeout(typing.get(key)?.timer);
  // Karşı taraf 3 saniyede bir haber verir; haber kesilirse gösterge kendiliğinden kalkar.
  const timer = setTimeout(() => stopTyping(event.convoId, event.userId), 5000);
  typing.set(key, { convoId: event.convoId, name: event.name, kind: event.kind, timer });
  renderTyping();
}

function stopTyping(convoId, userId) {
  const key = `${convoId}:${userId}`;
  if (!typing.has(key)) return;
  clearTimeout(typing.get(key).timer);
  typing.delete(key);
  renderTyping();
}

function typingEl(convo) {
  const who = [...typing.values()].find((x) => x.convoId === convo.id);
  if (!who) return null;
  const key = who.kind === 'voice' ? 'recording' : 'typing';
  const text = convo.title ? t(`${key}Name`, { name: who.name }) : t(key);
  return h('span', { className: 'typing' }, who.kind === 'voice' ? icon('mic') : '', text);
}

function renderTyping() {
  renderConvos();
  if (current) renderHeader();
}

let lastTyping = 0;
function sendTyping(kind, id = current) {
  if (!id || Date.now() - lastTyping < 3000) return;
  lastTyping = Date.now();
  api(`/api/convos/${id}/typing`, { method: 'POST', json: { kind } }).catch(() => {});
}

// ---- Okundu bilgisi
function onRead(event) {
  const convo = convos.find((c) => c.id === event.convoId);
  const member = convo?.members.find((m) => m.id === event.userId);
  if (member) member.lastRead = Math.max(member.lastRead, event.lastRead);
  if (event.userId === me.id) loadConvos().catch(() => {}); // başka cihazda okundu: rozet silinsin
  else if (event.convoId === current) updateTicks();
}

// Grupta çift tik, herkes okuyunca çıkar.
function readUpTo(convo) {
  const others = convo.members.filter((m) => m.id !== me.id);
  return others.length ? Math.min(...others.map((m) => m.lastRead)) : 0;
}

function updateTicks() {
  const convo = convos.find((c) => c.id === current);
  if (!convo) return;
  const upTo = readUpTo(convo);
  for (const el of $('messages').querySelectorAll('.message.mine .ticks')) {
    const read = Number(el.closest('.message').dataset.id) <= upTo;
    if (el.classList.contains('read') === read && el.firstChild) continue;
    el.classList.toggle('read', read);
    el.title = t(read ? 'read' : 'sent');
    el.replaceChildren(icon(read ? 'checks' : 'check'), h('span', { className: 'sr', textContent: el.title }));
  }
  // Grupta çift tik herkes okuyunca çıktığı için ayrıca kaç kişinin gördüğü yazar; dokununca kimin görmediği açılır.
  const people = others(convo);
  for (const el of $('messages').querySelectorAll('.message.mine .seen')) {
    const id = Number(el.closest('.message').dataset.id);
    el.textContent = t('seenCount', { seen: people.filter((m) => m.lastRead >= id).length, total: people.length });
  }
}

function showSeen(m) {
  const people = others(convos.find((c) => c.id === m.convoId)).sort((a, z) => a.name.localeCompare(z.name, locale()));
  const part = (key, list) => [h('h3', { textContent: t(key, { count: list.length }) }),
    h('p', { textContent: list.map((x) => x.name).join(', ') || '–' })];
  $('seen-list').replaceChildren(...part('notSeenBy', people.filter((x) => x.lastRead < m.id)),
    ...part('seenBy', people.filter((x) => x.lastRead >= m.id)));
  $('seen-dialog').showModal();
}

// ---- Mesaj sesi
// Tarayıcılar ilk dokunuştan önce ses çalmaya izin vermez; ses dosyası gerekmez, tonlar burada üretilir.
let audio = null;
function unlockAudio() {
  audio ??= new AudioContext();
  audio.resume();
}
addEventListener('pointerdown', unlockAudio);
addEventListener('keydown', unlockAudio);

function playSound() {
  if (!audio) return;
  audio.resume();
  [[880, 0], [1175, 0.13]].forEach(([frequency, delay]) => {
    const start = audio.currentTime + delay;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.25, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.22);
  });
}

// ---- Telefon bildirimi
const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function subscribePush() {
  await navigator.serviceWorker.register(`/sw.js?lang=${lang}`);
  const registration = await navigator.serviceWorker.ready;
  const { key } = await api('/api/push-key');
  const applicationServerKey = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  await api('/api/push', { method: 'POST', json: { endpoint: subscription.endpoint } });
}

function setupPush() {
  if (!pushSupported) return; // HTTPS olmadan da burada kalır; uygulama bildirimsiz çalışmaya devam eder
  $('push-banner').hidden = Notification.permission !== 'default' || Date.now() - pushLater() < PUSH_LATER;
  // Her açılışta yenilenir: abonelik adresi değişmiş veya hesap değişmiş olabilir.
  if (Notification.permission === 'granted') subscribePush().catch((err) => console.error(err));
}

// "Sonra" denirse bant bu telefonda bir hafta görünmez.
const PUSH_LATER = 7 * 864e5;
function pushLater() {
  try {
    return Number(localStorage.getItem('pushLater')) || 0;
  } catch {
    return 0;
  }
}
$('later-push').onclick = () => {
  $('push-banner').hidden = true;
  try {
    localStorage.setItem('pushLater', Date.now());
  } catch {}
};

$('enable-push').onclick = async () => {
  $('push-error').textContent = '';
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') await subscribePush();
    $('push-banner').hidden = true;
  } catch {
    $('push-error').textContent = t('pushFailed');
  }
};

async function pushSubscription() {
  if (!pushSupported) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) || null;
}

// Çıkış yapılan telefona artık bildirim gitmesin. Hata çıkışı engellemez.
async function disablePush() {
  const subscription = await pushSubscription();
  if (!subscription) return;
  await api('/api/push', { method: 'DELETE', json: { endpoint: subscription.endpoint } });
  await subscription.unsubscribe();
}

// ---- Sohbet listesi
const others = (c) => c.members.filter((m) => m.id !== me.id);
const convoName = (c) => c.title || others(c).map((m) => m.name).join(', ') || t('chat');
function convoAvatar(c) {
  if (c.classId) return h('span', { className: 'avatar hue-group class-avatar', textContent: c.title, ariaHidden: 'true' });
  const other = others(c)[0];
  return c.title || !other ? avatar(convoName(c), c.id, true) : avatar(other.name, other.id);
}

async function loadConvos() {
  convos = await api('/api/convos');
  renderConvos();
}

function listTime(at) {
  if (sameDay(at, Date.now())) return clock(at);
  if (sameDay(at, Date.now() - 864e5)) return t('yesterday');
  return new Date(at).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
}

function renderConvos() {
  const unread = convos.reduce((sum, c) => sum + c.unread, 0);
  document.title = unread ? `(${unread}) EDUCOM` : 'EDUCOM';
  $('chats-badge').hidden = !unread;
  $('chats-badge').textContent = unread;
  $('no-convos').hidden = convos.length > 0;
  $('convos').replaceChildren(...convos.map((c) => {
    let preview = typingEl(c);
    if (!preview) {
      const kind = c.lastImage && (isVoice(c.lastImage) ? 'mic' : isDoc(c.lastImage) ? 'file' : 'camera');
      preview = h('span', {}, kind ? icon(kind) : '', c.lastId ? snippet(c.lastBody, c.lastImage) : t('noMessagesYet'));
    }
    preview.classList.add('preview');
    const button = h('button', { className: 'convo', onclick: () => openConvo(c.id) },
      convoAvatar(c),
      h('span', { className: 'convo-text' },
        h('span', { className: 'convo-top' },
          h('strong', { textContent: convoName(c) }),
          c.lastAt ? h('time', { textContent: listTime(c.lastAt) }) : ''),
        h('span', { className: 'convo-bottom' },
          preview,
          c.unread ? h('span', { className: 'badge', textContent: c.unread, title: t('unread', { count: c.unread }) }) : '')));
    if (c.unread) button.classList.add('has-unread');
    if (c.id === current) button.setAttribute('aria-current', 'true');
    return h('li', {}, button);
  }));
}

// ---- Açık sohbet
function closeChat() {
  switchDraft(null);
  current = null;
  setReply(null);
  $('app').classList.remove('in-chat');
  $('chat-open').hidden = true;
  $('no-chat').hidden = false;
  renderConvos();
}

function headerSub(convo) {
  if (convo.classId) {
    const teachers = convo.members.filter((m) => m.role === 'teacher').length;
    return t('classMembers', { students: convo.members.length - teachers, teachers });
  }
  return convo.title ? convo.members.map((m) => (m.id === me.id ? t('you') : m.name)).join(', ') : '';
}

function renderHeader() {
  const convo = convos.find((c) => c.id === current);
  if (!convo) return;
  $('chat-avatar').replaceChildren(convoAvatar(convo));
  $('chat-name').textContent = convoName(convo);
  $('chat-sub').replaceChildren(typingEl(convo) || headerSub(convo));
  $('open-group').hidden = !convo.title;
  const ro = readOnly(convo);
  $('send-form').hidden = ro;
  $('read-only').hidden = !ro;
  $('read-only').textContent = convo.classId ? t('readOnlyClass') : t('readOnlyStudents');
  if (ro && replyTo) setReply(null);
}

// Yarım kalan yazı yazıldığı sohbette bekler; başka sohbete ya da hesaba taşınmaz. Süren ses kaydı atılır:
// sohbetten çıkınca mikrofon açık kalmasın.
const drafts = new Map(); // sohbet -> yazı
function switchDraft(id) {
  stopRecording(false);
  if (current) drafts.set(current, $('text').value);
  $('text').value = drafts.get(id) || '';
  updateSendButtons();
}

async function openConvo(id) {
  const convo = convos.find((c) => c.id === id);
  if (!convo) return closeChat();
  if (current !== id) {
    setReply(null);
    switchDraft(id);
  }
  current = id;
  pushDepth();
  $('app').classList.add('in-chat');
  $('no-chat').hidden = true;
  $('chat-open').hidden = false;
  renderHeader();
  $('send-error').textContent = '';
  renderConvos();
  const box = $('messages');
  box.replaceChildren();
  try {
    const list = await api(`/api/convos/${id}/messages`);
    if (current !== id) return;
    box.replaceChildren();
    prependOlder(list);
    box.scrollTop = box.scrollHeight;
    markRead();
  } catch (err) {
    $('send-error').textContent = err.message;
  }
}

function prependOlder(list) {
  const box = $('messages');
  box.querySelector('.older')?.remove();
  box.prepend(...list.map(messageEl));
  if (list.length === PAGE) {
    const older = h('button', { type: 'button', className: 'older', textContent: t('olderMessages') });
    older.onclick = async () => {
      const id = current;
      const oldHeight = box.scrollHeight;
      const before = box.querySelector('.message').dataset.id;
      try {
        const page = await api(`/api/convos/${id}/messages?before=${before}`);
        if (current !== id) return;
        prependOlder(page);
        box.scrollTop = box.scrollHeight - oldHeight;
      } catch (err) {
        $('send-error').textContent = err.message;
      }
    };
    box.prepend(older);
  }
  decorate();
}

// Gün ayıraçlarını koyar ve art arda gelen mesajları gruplar; her eklemeden sonra baştan hesaplanır.
function decorate() {
  const box = $('messages');
  for (const day of box.querySelectorAll('.day')) day.remove();
  const list = [...box.querySelectorAll('.message')];
  const joins = (a, b) => a && b && a.dataset.user === b.dataset.user && b.dataset.at - a.dataset.at < RUN_GAP && sameDay(+a.dataset.at, +b.dataset.at);
  list.forEach((el, i) => {
    const prev = list[i - 1];
    if (!prev || !sameDay(+prev.dataset.at, +el.dataset.at)) {
      el.before(h('div', { className: 'day' }, h('span', { textContent: dayLabel(+el.dataset.at) })));
    }
    el.classList.toggle('first', !joins(prev, el));
    el.classList.toggle('last', !joins(el, list[i + 1]));
  });
  updateTicks();
}

function quoteEl(m) {
  const quote = h('button', { type: 'button', className: 'quote' },
    h('strong', { textContent: m.replyName }),
    h('span', { textContent: snippet(m.replyBody, m.replyImage) }));
  quote.onclick = () => {
    const target = $(`m${m.replyId}`);
    if (!target) return;
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    target.classList.remove('flash');
    void target.offsetWidth; // animasyon tekrar başlasın
    target.classList.add('flash');
  };
  return quote;
}

function messageEl(m) {
  const mine = m.userId === me.id;
  const convo = convos.find((c) => c.id === m.convoId);
  const el = h('div', { className: `message${mine ? ' mine' : ''}`, id: `m${m.id}` });
  Object.assign(el.dataset, { id: m.id, user: m.userId, at: m.at });
  const bubble = h('div', { className: 'bubble' });
  if (!mine && convo?.title) {
    bubble.append(h('span', { className: `sender ${hue(m.userId)}` }, m.name,
      m.role === 'teacher' ? h('span', { className: 'role-badge', textContent: t('teacher') }) : ''));
  }
  if (m.replyId) bubble.append(quoteEl(m));
  if (m.image && isVoice(m.image)) {
    bubble.append(h('audio', { src: `/uploads/${m.image}`, controls: true, preload: 'metadata', ariaLabel: t('voiceFrom', { name: m.name }) }));
  } else if (m.image && isDoc(m.image)) {
    bubble.append(h('a', { className: 'file', href: `/uploads/${m.image}`, download: m.body },
      icon('file'),
      h('span', {}, h('strong', { textContent: m.body }), h('small', { textContent: m.image.split('.').pop().toUpperCase() }))));
  } else if (m.image) {
    const src = `/uploads/${m.image}`;
    const alt = t('photoAlt', { name: m.name });
    bubble.append(h('button', { type: 'button', className: 'photo', onclick: () => showPhoto(src, alt) },
      h('img', { src, alt, loading: 'lazy' })));
  }
  if (m.body && !(m.image && isDoc(m.image))) bubble.append(h('p', { textContent: m.body }));
  bubble.append(h('span', { className: 'meta' },
    h('time', { textContent: clock(m.at), title: new Date(m.at).toLocaleString(locale()) }),
    mine ? h('span', { className: 'ticks' }) : '',
    mine && convo && others(convo).length > 1 ? h('button', { type: 'button', className: 'seen', onclick: () => showSeen(m) }) : ''));
  el.append(bubble);
  // Sınıf grubunda öğrenci yazamadığı için yanıt da veremez.
  if (!readOnly(convo)) {
    el.append(h('button', { type: 'button', className: 'icon-button reply', title: t('reply'), ariaLabel: t('reply'), onclick: () => setReply(m) }, icon('reply')));
    swipeToReply(el, m);
  }
  // Kendi mesajını herkes, öğrencinin mesajını öğretmen siler (sunucu da aynı kuralı uygular).
  if (mine || (isTeacher() && m.role === 'student')) {
    el.append(h('button', { type: 'button', className: 'icon-button msg-delete', title: t('delete'), ariaLabel: t('delete'), onclick: () => deleteMessage(m) }, icon('trash')));
    // Telefonda üzerine gelme yok: balona dokununca sil düğmesi görünür.
    bubble.addEventListener('click', (e) => {
      if (!e.target.closest('button, audio') && matchMedia('(pointer: coarse)').matches) el.classList.toggle('show-actions');
    });
  }
  return el;
}

async function deleteMessage(m) {
  if (!confirm(t('deleteMessageConfirm'))) return;
  try {
    await api(`/api/convos/${m.convoId}/messages/${m.id}`, { method: 'DELETE' });
    removeMessage(m.id);
    loadConvos();
  } catch (err) {
    $('send-error').textContent = err.message;
  }
}

function removeMessage(id) {
  $(`m${id}`)?.remove();
  if (replyTo?.id === id) setReply(null);
  decorate();
}

// Telefonda mesajı sağa kaydırınca yanıtlanır; dikey kaydırma (sayfayı gezme) bozulmaz.
function swipeToReply(el, m) {
  let start = null;
  const reset = () => {
    start = null;
    el.style.transform = '';
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && !e.target.closest('audio')) start = { x: e.clientX, y: e.clientY, dx: 0 };
  });
  el.addEventListener('pointermove', (e) => {
    if (!start) return;
    const dx = e.clientX - start.x;
    if (Math.abs(e.clientY - start.y) > Math.abs(dx) + 10) return reset();
    start.dx = dx;
    el.style.transform = `translateX(${Math.max(0, Math.min(dx, 80))}px)`;
  });
  el.addEventListener('pointerup', () => {
    if (start?.dx > 60) setReply(m);
    reset();
  });
  el.addEventListener('pointercancel', reset);
}

function addMessage(m) {
  if ($(`m${m.id}`)) return; // hem POST yanıtından hem canlı akıştan gelebilir
  const box = $('messages');
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
  box.append(messageEl(m));
  decorate();
  if (nearBottom || m.userId === me.id) box.scrollTop = box.scrollHeight;
}

async function markRead() {
  if (!current || document.hidden) return;
  const id = current;
  const convo = convos.find((c) => c.id === id);
  if (convo) convo.unread = 0;
  renderConvos();
  await api(`/api/convos/${id}/read`, { method: 'POST' }).catch(() => {});
}

document.addEventListener('visibilitychange', () => {
  if (!me) return;
  if (!document.hidden) markRead();
});

// ---- Yanıt
function setReply(m) {
  replyTo = m;
  $('reply-bar').hidden = !m;
  if (!m) return;
  $('reply-name').textContent = t('replyingTo', { name: m.userId === me.id ? t('you') : m.name });
  $('reply-snippet').textContent = snippet(m.body, m.image);
  $('text').focus();
}
$('reply-cancel').onclick = () => setReply(null);
const replyParam = (id) => (replyTo && current === id ? replyTo.id : undefined);

// ---- Mesaj gönderme
// Yazı yoksa mikrofon, yazı varsa gönder düğmesi görünür.
const canRecord = Boolean(window.MediaRecorder && navigator.mediaDevices);
function updateSendButtons() {
  const empty = !$('text').value.trim();
  $('record').hidden = !canRecord || !empty || Boolean(recorder);
  $('send').hidden = canRecord && empty && !recorder;
}

$('text').addEventListener('input', () => {
  updateSendButtons();
  if ($('text').value.trim()) sendTyping('text');
});

onSubmit($('send-form'), async () => {
  if (recorder) return stopRecording(true);
  const written = $('text').value;
  const body = written.trim();
  if (!body || !current) return;
  const id = current;
  $('send-error').textContent = '';
  try {
    const message = await api(`/api/convos/${id}/messages`, { method: 'POST', json: { body, replyTo: replyParam(id) } });
    // Metin ancak sunucu kaydettikten sonra silinir; hata olursa kullanıcının yazdığı kaybolmaz.
    // Yalnızca giden kısım silinir: bu arada yazdığı devamı kalır.
    const rest = (value) => (value.startsWith(written) ? value.slice(written.length) : value);
    lastTyping = 0;
    if (current === id) {
      $('text').value = rest($('text').value);
      setReply(null);
      addMessage(message);
    } else {
      drafts.set(id, rest(drafts.get(id) || ''));
    }
    updateSendButtons();
    loadConvos();
  } catch (err) {
    $('send-error').textContent = err.message;
  }
  $('text').focus();
});

$('text').addEventListener('keydown', (e) => {
  const desktop = matchMedia('(pointer: fine)').matches;
  if (e.key === 'Enter' && !e.shiftKey && desktop && !e.isComposing) {
    e.preventDefault();
    $('send-form').requestSubmit();
  }
});

// Yeniden kodlama boyutu küçültür ve fotoğraftaki konum bilgisini (EXIF) siler.
async function shrink(file, maxSide = MAX_SIDE, quality = 0.85) {
  if (file.type === 'image/gif') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = h('canvas', {
      width: Math.round(bitmap.width * scale),
      height: Math.round(bitmap.height * scale),
    });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // JPEG saydamlık taşımaz; saydam yerler siyah çıkmasın
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b || file), 'image/jpeg', quality));
  } catch {
    return file; // tarayıcı çözemediyse dosyayı olduğu gibi gönder, sunucu türü denetler
  }
}

async function upload(id, body, status, name) {
  $('send-error').textContent = t(status);
  const reply = replyParam(id);
  const params = new URLSearchParams({ ...(reply && { replyTo: reply }), ...(name && { name }) });
  try {
    const message = await api(`/api/convos/${id}/images?${params}`, { method: 'POST', body });
    $('send-error').textContent = '';
    if (current === id) {
      if (replyTo?.id === reply) setReply(null);
      addMessage(message);
    }
    loadConvos();
  } catch (err) {
    $('send-error').textContent = err.message;
  }
}

$('photo').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file || !current) return;
  if (file.type.startsWith('image/')) return upload(current, await shrink(file), 'sendingPhoto');
  // Belge olduğu gibi gider; türünü sunucu içeriğinden denetler.
  if (file.size > MAX_FILE) $('send-error').textContent = t('fileTooLarge');
  else upload(current, file, 'sendingFile', file.name);
});

// ---- Sesli mesaj: mikrofona dokununca kayıt başlar; gönder ile biter, çöp kutusu ile silinir.
let recorder = null;
let recording = null; // { id, stream, chunks, started, tick, send }

function setRecording(on) {
  $('send-form').classList.toggle('is-recording', on);
  $('text').hidden = on;
  $('attach').hidden = on;
  $('rec-strip').hidden = !on;
  updateSendButtons();
}

function stopRecording(send) {
  if (!recorder || recorder.state === 'inactive') return;
  recording.send = send;
  recorder.stop();
}

$('record').onclick = async () => {
  if (recorder || !current) return;
  const id = current;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    $('send-error').textContent = t('micDenied');
    return;
  }
  // İzin penceresi açıkken sohbetten çıkıldıysa ya da kayıt zaten başladıysa mikrofon kapanır.
  if (recorder || current !== id) {
    for (const track of stream.getTracks()) track.stop();
    return;
  }
  const chunks = [];
  recording = { id, stream, chunks, started: Date.now(), send: false };
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (e) => chunks.push(e.data);
  lastTyping = 0;
  const tick = () => {
    const s = Math.floor((Date.now() - recording.started) / 1000);
    $('rec-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    sendTyping('voice', recording.id);
    if (s >= 300) stopRecording(true); // 5 dakika, yükleme sınırının çok altında
  };
  recording.tick = setInterval(tick, 500);
  recorder.onstop = () => {
    const { send, started } = recording;
    clearInterval(recording.tick);
    for (const track of stream.getTracks()) track.stop();
    recorder = null;
    recording = null;
    setRecording(false);
    if (send && Date.now() - started > 1000) upload(id, new Blob(chunks, { type: chunks[0]?.type }), 'sendingVoice');
  };
  recorder.start();
  tick();
  setRecording(true);
};
$('rec-cancel').onclick = () => stopRecording(false);

// ---- Geri tuşu ve fotoğraf
$('back').onclick = () => history.back();
// Uygulamada kaç ekran derindeyiz: sohbet listesi 0; açık sohbet ve öbür sekmeler 1; ünite listesi 2; test 3.
function viewDepth() {
  if (!me) return 0;
  if (tab === 'chats') return (current ? 1 : 0) + ($('photo-dialog').open ? 1 : 0);
  if (tab !== 'quiz') return 1;
  return $('quiz-run').hidden ? ($('quiz-home').hidden ? 2 : 1) : 3;
}

// Her ekran için geçmişe bir kayıt konur; telefonun geri tuşu uygulamadan çıkmak yerine bir ekran geri gider.
let goingBack = false;
function pushDepth() {
  if (goingBack) return;
  for (let d = (history.state?.depth || 0) + 1; d <= viewDepth(); d++) history.pushState({ depth: d }, '');
}

// Bir ekran geri. Öğrenci testten çıkmaktan vazgeçtiyse false.
function stepBack() {
  if ($('photo-dialog').open) $('photo-dialog').close();
  else if (tab === 'chats') closeChat();
  else if (tab !== 'quiz' || !$('quiz-home').hidden) showTab('chats');
  else if (!$('quiz-run').hidden) return endQuiz();
  else quizHome();
  return true;
}

addEventListener('popstate', () => {
  const depth = history.state?.depth || 0;
  // Ekrandaki düğmelerle zaten geri gelindiyse geçmişteki fazla kayıt atlanır.
  if (viewDepth() <= depth) return depth ? history.back() : undefined;
  goingBack = true;
  while (viewDepth() > depth && stepBack());
  goingBack = false;
  pushDepth(); // testten çıkmaktan vazgeçildiyse kayıt geri konur
});

// Fotoğraf uygulama içinde büyür; yeni sekme açılınca telefonda oturum çerezi gitmiyordu.
function showPhoto(src, alt) {
  Object.assign($('photo-big'), { src, alt });
  $('photo-dialog').showModal();
  pushDepth();
}
$('photo-dialog').onclick = () => history.back();
$('photo-dialog').oncancel = (e) => { e.preventDefault(); history.back(); };

// ---- Pencereler
for (const button of document.querySelectorAll('dialog .cancel')) {
  button.onclick = () => button.closest('dialog').close();
}

const personInfo = (u) => [u.username && `@${u.username}`, u.role === 'teacher' ? t('teacher') : u.classes].filter(Boolean).join(' · ');
const personRow = (u, checkbox) =>
  h('li', {}, h('label', {},
    checkbox ? h('input', { type: 'checkbox', name: 'user', value: u.id }) : '',
    avatar(u.name, u.id),
    h('span', { className: 'person-text' }, h('span', { textContent: u.name }), h('small', { textContent: personInfo(u) }))));

$('open-new').onclick = async () => {
  const form = $('new-form');
  form.reset();
  formError(form, '');
  $('title-field').hidden = true;
  const users = await api('/api/users').catch((err) => {
    formError(form, err.message);
    return [];
  });
  $('no-people').hidden = users.length > 0;
  $('people').replaceChildren(...users.map((u) => personRow(u, true)));
  $('new-dialog').showModal();
};

$('people').addEventListener('change', () => {
  $('title-field').hidden = $('new-form').querySelectorAll('[name=user]:checked').length < 2;
});

onSubmit($('new-form'), async (e) => {
  const form = e.target;
  const userIds = [...form.querySelectorAll('[name=user]:checked')].map((c) => Number(c.value));
  try {
    const { id } = await api('/api/convos', { method: 'POST', json: { userIds, title: form.elements.title.value } });
    $('new-dialog').close();
    await loadConvos();
    await openConvo(id);
  } catch (err) {
    formError(form, err.message);
  }
});

// ---- Grup bilgisi. Sınıf grubunda yalnızca üyeler görünür; adı ve üyeliği okul belirler.
$('open-group').onclick = async () => {
  const convo = convos.find((c) => c.id === current);
  if (!convo?.title) return;
  const isClass = Boolean(convo.classId);
  const form = $('group-form');
  form.reset();
  formError(form, '');
  form.elements.title.value = convo.title;
  form.elements.title.required = !isClass;
  form.elements.title.readOnly = readOnly(convo); // yazamadığı grubun adını da değiştiremez (sunucu da reddeder)
  for (const id of ['group-title-field', 'group-add-section', 'leave-group', 'group-save']) $(id).hidden = isClass;
  $('class-group-hint').hidden = !isClass;
  // Öğretmenler üstte, sonra ada göre.
  const members = [...convo.members].sort((a, z) => (z.role === 'teacher') - (a.role === 'teacher') || a.name.localeCompare(z.name, locale()));
  $('group-members').replaceChildren(...members.map((m) => personRow(m.id === me.id ? { ...m, name: t('you') } : m, false)));
  if (!isClass) {
    const users = await api('/api/users').catch((err) => {
      formError(form, err.message);
      return [];
    });
    const outside = users.filter((u) => !convo.members.some((m) => m.id === u.id));
    $('no-add').hidden = outside.length > 0;
    $('group-add').replaceChildren(...outside.map((u) => personRow(u, true)));
  }
  $('group-dialog').showModal();
};

onSubmit($('group-form'), async (e) => {
  const form = e.target;
  const id = current;
  const convo = convos.find((c) => c.id === id);
  const title = form.elements.title.value.trim();
  const userIds = [...form.querySelectorAll('[name=user]:checked')].map((c) => Number(c.value));
  try {
    if (title !== convo.title) await api(`/api/convos/${id}`, { method: 'PATCH', json: { title } });
    if (userIds.length) await api(`/api/convos/${id}/members`, { method: 'POST', json: { userIds } });
    $('group-dialog').close();
    await loadConvos();
    renderHeader();
  } catch (err) {
    formError(form, err.message);
  }
});

$('leave-group').onclick = async () => {
  if (!confirm(t('leaveConfirm'))) return;
  try {
    await api(`/api/convos/${current}/members/me`, { method: 'DELETE' });
    $('group-dialog').close();
    await loadConvos();
    history.back(); // sohbetten çıkıp listeye döner
  } catch (err) {
    formError($('group-form'), err.message);
  }
};

const classOptions = (select) => select.replaceChildren(...me.classes.map((c) => h('option', { value: c.id, textContent: c.name })));
const gradeChoices = () => [...new Set([9, 10, 11, 12, ...me.classes.map((c) => c.grade)])].sort((a, z) => a - z);
const gradeOptions = (select) => select.replaceChildren(...gradeChoices().map((g) => h('option', { value: g, textContent: t('gradeN', { grade: g }) })));

// ---- Ödevler
let homework = [];

async function loadHomework() {
  try {
    homework = await api('/api/homework');
    $('homework-error').textContent = '';
    renderHomework();
  } catch (err) {
    $('homework-error').textContent = err.message;
  }
}

function homeworkEl(hw) {
  const days = daysUntil(hw.due);
  const exam = hw.kind === 'exam';
  const who = hw.own ? t('ownTag') : isTeacher() ? `${hw.className} · ${hw.teacherName}` : hw.teacherName;
  return h('li', { className: `item${days < 0 ? ' over' : ''}` },
    subjectTile(hw.subject),
    h('div', { className: 'item-main' },
      h('div', { className: 'item-head' },
        h('p', { className: 'item-title', textContent: hw.title }),
        exam ? h('span', { className: 'tag', textContent: t('kindExam') }) : ''),
      h('p', { className: 'item-sub', textContent: `${hw.subject} · ${who}` }),
      // Bugün ve yarının tarihi zaten grup başlığında yazar.
      days < 0 || days > 1 ? h('p', { className: 'item-sub', textContent: dateLabel(hw.due) + (days > 1 ? ` · ${t('dueIn', { count: days })}` : '') }) : '',
      hw.body ? h('p', { className: 'item-body', textContent: hw.body }) : '',
      ...homeworkTest(hw, exam)),
    hw.own || hw.teacherId === me.id ? deleteButton(() => deleteHomework(hw)) : '');
}

// Ödeve bağlı test: öğrenci çözer ya da puanını görür; öğretmen sınıfta kimin çözdüğünü ve ortalamayı görür.
// Yazılıda öğrenciye o dersin ünitelerine giden "Çalış" düğmesi çıkar.
function homeworkTest(hw, exam) {
  if (!hw.unit) {
    return exam && !isTeacher() ? [h('button', { type: 'button', className: 'hw-action', textContent: t('study'), onclick: () => openTest(hw.subject) })] : [];
  }
  const label = h('p', { className: 'hw-test', textContent: t('linkedTest', { unit: hw.unit }) });
  if (!isTeacher()) {
    return [label, ...(hw.result
      ? [h('p', { className: 'hw-score', textContent: t('testDone', { correct: hw.result.correct, total: hw.result.total }) })]
      : [h('p', { className: 'hint', textContent: t('testOnce') }), h('button', { type: 'button', className: 'primary hw-action', textContent: t('solveTest'), onclick: () => openTest(hw.subject, hw.unit) })])];
  }
  const done = hw.results.filter((r) => r.total);
  const pct = done.length && Math.round((done.reduce((n, r) => n + r.correct, 0) / done.reduce((n, r) => n + r.total, 0)) * 100);
  const summary = done.length ? t('testStats', { done: done.length, students: hw.results.length, pct }) : t('testNone', { students: hw.results.length });
  return [label, h('details', { className: 'hw-results' }, h('summary', { textContent: summary }),
    h('ul', {}, ...hw.results.map((r) => h('li', { className: r.total ? '' : 'missing' },
      h('span', { textContent: r.name }), h('span', { textContent: r.total ? `${r.correct}/${r.total}` : t('notDone') })))))];
}

// Ödev kartından Tekrar'a: dersin ünite listesi açılır, bağlı test varsa doğrudan test başlar.
async function openTest(subject, unit) {
  showTab('quiz');
  await loadQuiz();
  if (!quiz?.subjects.some((s) => s.subject === subject)) return;
  openUnits(subject);
  if (unit) openUnit(subject, unit);
}

function renderHomework() {
  const upcoming = homework.filter((x) => daysUntil(x.due) >= 0);
  const past = homework.filter((x) => daysUntil(x.due) < 0).reverse();
  const groups = new Map(); // başlık anahtarı -> ödevler; liste teslim tarihine göre sıralı gelir
  for (const hw of upcoming) {
    const days = daysUntil(hw.due);
    const key = days === 0 ? 'today' : days === 1 ? 'tomorrow' : days <= 7 ? 'nextDays' : 'later';
    groups.set(key, [...(groups.get(key) || []), hw]);
  }
  $('homework-list').replaceChildren(...[...groups].map(([key, list]) => h('section', {},
    h('h2', { className: 'group-title' }, t(key), key === 'today' || key === 'tomorrow' ? h('small', { textContent: dateLabel(list[0].due) }) : ''),
    h('ul', { className: 'list' }, ...list.map(homeworkEl)))));
  $('no-homework').hidden = upcoming.length > 0;
  $('homework-past').hidden = !past.length;
  $('homework-past').querySelector('summary').textContent = `${t('pastHomework')} (${past.length})`;
  $('homework-past-list').replaceChildren(...past.map(homeworkEl));
}

async function deleteHomework(hw) {
  if (!confirm(t('deleteHomeworkConfirm'))) return;
  try {
    await api(hw.own ? `/api/homework/own/${hw.id}` : `/api/homework/${hw.id}`, { method: 'DELETE' });
    loadHomework();
  } catch (err) {
    $('homework-error').textContent = err.message;
  }
}

// Öğretmen ödeve ünite testi bağlayabilir: seçili sınıfın seviyesinde, yazılan dersin üniteleri listelenir.
const catalogs = new Map(); // sınıf seviyesi -> /api/quiz yanıtı (söz)
async function fillTestUnits() {
  const f = $('homework-form').elements;
  const grade = me.classes.find((c) => c.id === Number(f.classId.value))?.grade;
  if (!grade) return;
  if (!catalogs.has(grade)) catalogs.set(grade, api(`/api/quiz?grade=${grade}`).catch(() => catalogs.delete(grade) && null));
  const subject = (await catalogs.get(grade))?.subjects.find((s) => s.subject === f.subject.value.trim());
  const units = subject ? subject.units.filter((u) => u.count) : [];
  const keep = f.unit.value;
  f.unit.replaceChildren(h('option', { value: '', textContent: t('noTest') }), ...units.map((u) => h('option', { value: u.name, textContent: u.name })));
  f.unit.value = units.some((u) => u.name === keep) ? keep : '';
}
$('homework-form').elements.classId.onchange = fillTestUnits;
$('homework-form').elements.subject.oninput = fillTestUnits;

// Öğretmen sınıfına ödev ya da yazılı verir; öğrenci aynı formla kendine ekler (sınıf, test ve duyuru alanları kapalı).
$('new-homework').onclick = () => {
  const form = $('homework-form');
  form.reset();
  formError(form, '');
  for (const set of form.querySelectorAll('fieldset.teacher-only')) set.disabled = !isTeacher();
  if (isTeacher()) {
    classOptions(form.elements.classId);
    catalogs.clear(); // yeni eklenen sorular ve üniteler de listede olsun
    fillTestUnits();
  }
  form.elements.due.min = todayIso();
  $('homework-dialog').showModal();
};

onSubmit($('homework-form'), async (e) => {
  const form = e.target;
  const f = form.elements;
  const item = { kind: f.kind.value, subject: f.subject.value, title: f.title.value, body: f.body.value, due: f.due.value };
  try {
    if (!isTeacher()) {
      await api('/api/homework/own', { method: 'POST', json: item });
      $('homework-dialog').close();
      return loadHomework();
    }
    const announce = f.announce.checked;
    const hw = await api('/api/homework', { method: 'POST', json: { ...item, classId: Number(f.classId.value), unit: f.unit.value, announce } });
    // Duyuru sınıf grubuna normal mesaj olarak gider; telefon bildirimini de o getirir.
    let failed = '';
    if (announce) {
      const cls = me.classes.find((c) => c.id === hw.classId);
      const lines = [t(hw.kind === 'exam' ? 'examAnnouncement' : 'hwAnnouncement', { subject: hw.subject, title: hw.title, due: dateLabel(hw.due) })];
      if (hw.unit) lines.push(t('announceTest', { unit: hw.unit }));
      await api(`/api/convos/${cls.convoId}/messages`, { method: 'POST', json: { body: lines.join('\n') } })
        .catch((err) => { failed = t('announceFailed', { error: err.message }); });
    }
    $('homework-dialog').close();
    await loadHomework();
    if (failed) $('homework-error').textContent = failed;
  } catch (err) {
    formError(form, err.message);
  }
});

// ---- Yönetim paneli: kayıt kodları, sınıflar, kişiler
const ADMIN_PAGE = 50; // okulun tamamı listelenmez; arama daraltır
let admin = null; // { classes, users }
let managed = null; // penceresi açık olan kişi

async function loadAdmin() {
  try {
    admin = await api('/api/admin');
    $('admin-error').textContent = '';
    renderAdmin();
  } catch (err) {
    $('admin-error').textContent = err.message;
  }
}

const roleLabel = (u) => (u.admin ? t('admin') : t(u.role));
const classList = (value) => value.split(',').map((c) => c.trim()).filter(Boolean);

function renderAdmin() {
  $('no-classes').hidden = admin.classes.length > 0;
  // Sınıfa dokununca kişiler o sınıfa göre süzülür.
  $('admin-classes').replaceChildren(...admin.classes.map((c) => h('li', {}, h('button', {
    type: 'button',
    textContent: t('classCount', { name: c.name, students: c.students, teachers: c.teachers }),
    onclick: () => {
      $('admin-search').value = c.name;
      renderAdmin();
    },
  }))));
  const query = $('admin-search').value.trim().toLocaleLowerCase(locale());
  const found = admin.users.filter((u) => `${u.name} @${u.username} ${u.classes}`.toLocaleLowerCase(locale()).includes(query));
  $('admin-users').replaceChildren(...found.slice(0, ADMIN_PAGE).map((u) =>
    h('li', {}, h('button', { type: 'button', className: 'person-row', onclick: () => openPerson(u) },
      avatar(u.name, u.id),
      h('span', {},
        h('strong', { textContent: u.id === me.id ? `${u.name} (${t('you')})` : u.name }),
        h('small', { textContent: [`@${u.username}`, roleLabel(u), u.classes].filter(Boolean).join(' · ') }))))));
  $('admin-more').hidden = found.length <= ADMIN_PAGE;
  $('admin-more').textContent = t('morePeople', { count: found.length - ADMIN_PAGE });
}
$('admin-search').oninput = renderAdmin;

onSubmit($('invite-form'), async (e) => {
  const form = e.target;
  const f = form.elements;
  formError(form, '');
  try {
    const made = await api('/api/admin/invites', { method: 'POST', json: { role: f.role.value, classes: classList(f.classes.value), count: Number(f.count.value) } });
    $('invite-codes').value = made.map((m) => `${m.code}   ${m.link}`).join('\n');
    $('invite-copy').textContent = t('copy');
    $('invite-result').hidden = false;
    loadAdmin(); // yeni açılan sınıf listede görünsün
  } catch (err) {
    formError(form, err.message);
  }
});
$('invite-copy').onclick = () => navigator.clipboard.writeText($('invite-codes').value)
  .then(() => { $('invite-copy').textContent = t('copied'); }, () => $('invite-codes').select());

function openPerson(u) {
  managed = u;
  const form = $('person-form');
  formError(form, '');
  $('person-name').textContent = u.name;
  $('person-sub').textContent = `@${u.username} · ${roleLabel(u)}`;
  form.elements.classes.value = u.classes;
  $('person-password').hidden = true;
  // Kendi şifresini ve hesabını Profil'den yönetir.
  $('person-reset').hidden = $('person-remove').hidden = u.id === me.id;
  $('person-dialog').showModal();
}

onSubmit($('person-form'), async (e) => {
  try {
    await api(`/api/admin/users/${managed.id}/classes`, { method: 'PUT', json: { classes: classList(e.target.elements.classes.value) } });
    if (managed.id === me.id) me = await api('/api/me');
    $('person-dialog').close();
    loadAdmin();
  } catch (err) {
    formError(e.target, err.message);
  }
});

$('person-reset').onclick = async () => {
  if (!confirm(t('resetConfirm', { name: managed.name }))) return;
  try {
    const { password } = await api(`/api/admin/users/${managed.id}/reset`, { method: 'POST' });
    $('person-password').textContent = t('tempPassword', { password });
    $('person-password').hidden = false;
  } catch (err) {
    formError($('person-form'), err.message);
  }
};

$('person-remove').onclick = async () => {
  if (!confirm(t('removeConfirm', { name: managed.name }))) return;
  try {
    await api(`/api/admin/users/${managed.id}`, { method: 'DELETE' });
    $('person-dialog').close();
    loadAdmin();
  } catch (err) {
    formError($('person-form'), err.message);
  }
};

// ---- Yazılıya hazırlık: ders -> ünite -> sorular
let quiz = null; // { grade, subjects: [{ subject, source, units: [{ name, topics, count }] }] }
let openSubject = null; // ünite listesi açık olan ders
let run = null; // { subject, unit, all, list, index, right, open, lesson, mistakes }

let quizPanel = 'home';
// Telefonda ünite listesinde üst çubuk, testte sekmeler de kalkar; ekran derse kalır (style.css, data-panel).
function showPanelChrome() {
  $('app').dataset.panel = tab === 'quiz' ? quizPanel : '';
  $('new-question').hidden = tab !== 'quiz' || quizPanel !== 'home';
}
function showQuizPanel(name) {
  quizPanel = name;
  showPanelChrome();
  for (const panel of ['home', 'units', 'run', 'mistakes']) $(`quiz-${panel}`).hidden = panel !== name;
  $('view-quiz').scrollTop = 0;
  pushDepth();
}

async function loadQuiz(grade) {
  const asked = isTeacher() ? grade || quiz?.grade : null;
  try {
    quiz = await api(asked ? `/api/quiz?grade=${asked}` : '/api/quiz');
    $('quiz-error').textContent = '';
    renderSubjects();
    if (openSubject) renderUnits();
  } catch (err) {
    $('quiz-error').textContent = err.message;
  }
}

function renderSubjects() {
  $('quiz-title').textContent = quiz.grade ? t('quizTitle', { grade: quiz.grade }) : t('tabQuiz');
  gradeOptions($('quiz-grade'));
  $('quiz-grade').value = quiz.grade;
  $('no-questions').hidden = quiz.subjects.length > 0;
  $('quiz-subjects').replaceChildren(...quiz.subjects.map((s) => {
    const done = isTeacher() ? 0 : s.units.filter((u) => u.score).length;
    const units = `${done ? `${done}/` : ''}${s.units.length} ${t('unitsWord')}`;
    return h('li', {}, h('button', { type: 'button', className: 'row', onclick: () => openUnits(s.subject) },
      subjectTile(s.subject),
      h('span', { className: 'row-text' },
        h('strong', { textContent: s.subject }),
        h('small', { textContent: `${units} · ${t('questionsCount', { count: s.units.reduce((n, u) => n + u.count, 0) })}` }),
        segments(s.units.map((u) => (u.score ? (isWeak(u.score) ? 'weak' : 'done') : '')))),
      icon('next')));
  }));
}
// Yarıdan azı doğruysa ünite zayıf görünür; öğretmen hangi konuya dönmesi gerektiğini görür.
const isWeak = ({ correct, total }) => correct / total < .5;
$('quiz-grade').onchange = () => {
  openSubject = null;
  loadQuiz(Number($('quiz-grade').value));
};

function openUnits(subject) {
  run = null; // yarım testteyken başka ödevin testine geçilmiş olabilir
  openSubject = subject;
  renderUnits();
  showQuizPanel('units');
}

function renderUnits() {
  const s = quiz.subjects.find((x) => x.subject === openSubject);
  if (!s) {
    openSubject = null;
    return showQuizPanel('home');
  }
  $('units-subject').replaceChildren(subjectTile(s.subject), s.subject);
  $('units-source').textContent = s.source ? t('sourceLabel', { source: s.source }) : '';
  // Sorusu olmayan ünite görünür ama açılmaz; böylece programın tamamı listede durur.
  $('units-list').replaceChildren(...s.units.map((u, i) =>
    h('li', { className: 'item' },
      h('span', { className: 'unit-no', textContent: i + 1 }),
      h('div', { className: 'item-main' },
        h('p', { className: 'item-title', textContent: u.name || t('otherUnit') }),
        u.topics ? h('p', { className: 'item-sub topics', textContent: u.topics }) : '',
        ...(u.score ? scoreEl(u.score) : []),
        h('div', { className: 'item-actions' },
          u.lessons ? h('button', { type: 'button', className: 'lesson-link', textContent: t('lessonButton', { count: u.lessons }), onclick: () => openUnit(s.subject, u.name, true) }) : '',
          u.count
            ? h('button', { type: 'button', className: 'tinted unit-test', textContent: t('testButton', { count: u.count }), onclick: () => openUnit(s.subject, u.name) })
            : h('p', { className: 'item-sub', textContent: t('comingSoon') }))))));
}
function scoreEl({ correct, total, students }) {
  const pct = Math.round((correct / total) * 100);
  const weak = isWeak({ correct, total });
  const parts = isTeacher() ? 10 : total; // öğretmende onluk dilimler, öğrencide her dilim bir soru
  const filled = Math.round((correct / total) * parts);
  return [h('p', { className: `unit-score${weak ? ' weak' : ''}`, textContent: isTeacher() ? t('classScore', { pct, students }) : t('lastScore', { correct, total }) }),
    segments(Array.from({ length: parts }, (_, i) => (i < filled ? (weak ? 'weak' : 'done') : '')))];
}

function quizHome() {
  openSubject = null;
  showQuizPanel('home');
}
$('units-back').onclick = quizHome;

async function openUnit(subject, unit, lesson = false) {
  const params = new URLSearchParams({ subject, unit });
  if (isTeacher()) params.set('grade', quiz.grade);
  try {
    const list = await api(`/api/quiz/${lesson ? 'lesson' : 'questions'}?${params}`);
    $('quiz-error').textContent = '';
    if (list.length) startQuiz(subject, unit, list, lesson);
  } catch (err) {
    $('quiz-error').textContent = err.message;
  }
}

// Konu anlatımında her bölüm önce konuyu anlatır, ardından o konudan bir soru sorar; sıra karışmaz, sonuç kaydedilmez.
// Yanlışlarım: derse göre yanlış sayıları; derse dokununca o dersin yanlışları test olarak açılır.
async function openMistakes() {
  try {
    const list = await api('/api/quiz/mistakes');
    $('quiz-error').textContent = '';
    const bySubject = new Map();
    for (const q of list) bySubject.set(q.subject, [...(bySubject.get(q.subject) || []), q]);
    $('no-mistakes').hidden = list.length > 0;
    $('mistakes-subjects').replaceChildren(...[...bySubject].map(([subject, questions]) =>
      h('li', {}, h('button', { type: 'button', className: 'row', onclick: () => startQuiz(subject, subject, questions, false, true) },
        subjectTile(subject),
        h('span', { className: 'row-text' }, h('strong', { textContent: subject }), h('small', { textContent: t('mistakesCount', { count: questions.length }) })),
        icon('next')))));
    showQuizPanel('mistakes');
  } catch (err) {
    $('quiz-error').textContent = err.message;
  }
}
$('mistakes-open').onclick = openMistakes;
$('mistakes-back').onclick = quizHome;

// Şıklar da her seferinde karışır: bazı ünitelerde doğru cevap hep aynı harfte toplanmıştı, öğrenci okumadan tahmin edebiliyordu.
function mixChoices(q) {
  if (!q.choices) return q;
  const order = shuffle(q.choices.map((_, i) => i));
  return { ...q, choices: order.map((i) => q.choices[i]), answer: order.indexOf(q.answer) };
}

function startQuiz(subject, unit, all, lesson = false, mistakes = false) {
  const list = (lesson ? all : shuffle([...all]).slice(0, QUIZ_SIZE)).map(mixChoices);
  run = { subject, unit, all, list, multiple: list.filter((q) => q.choices).length, index: 0, right: 0, open: 0, marks: [], lesson, mistakes,
    resultId: undefined, saving: Promise.resolve() };
  $('quiz-subject').textContent = unit || t('otherUnit');
  showQuizPanel('run');
  renderQuestion();
}

// Ödev testi (sonuç satırı daha ilk cevapta açılmıştır) yarıda bırakılıyorsa sorulur; vazgeçilirse false döner.
function endQuiz() {
  if (run.resultId && run.index < run.list.length && !confirm(t('leaveTestConfirm'))) return false;
  const { mistakes, saving } = run;
  run = null;
  if (mistakes) {
    showQuizPanel('mistakes');
    openMistakes();
  } else {
    showQuizPanel(openSubject ? 'units' : 'home');
    saving.then(() => loadQuiz()); // listede yeni puan görünsün
  }
  return true;
}

// Her cevaptan sonra çağrılır. Sunucu yarım sonucu yalnızca çözülmemiş ödev testinde kaydeder (id döner),
// böylece cevapları görüp son soruda çıkan öğrenci testi baştan çözmüş sayılmaz. done: test bitti, her sonuç kaydedilir.
function saveResult(done) {
  const r = run;
  const { subject, unit, right: correct, multiple: total } = r;
  r.saving = r.saving
    .then(() => api('/api/quiz/results', { method: 'POST', json: { subject, unit, correct, total, done, id: r.resultId } }))
    .then(({ id }) => { r.resultId = id; })
    .catch((err) => { if (done) $('quiz-error').textContent = err.message; });
}
$('quiz-back').onclick = endQuiz;

// OLY: konu anlatımına ve testlere eşlik eden maskot; OAL logosunun kendisi, üstünde gözler. mood: idle | happy | oops.
// Gövde, açılış animasyonunun iplik yollarından çizilir; aynı çizim iki yerde tutulmaz. Çizim süs, söz gerçek metin.
const OAL_THREAD = [...document.querySelectorAll('#splash path')].map((p) => p.getAttribute('d')).join(' ');
function mascot(mood, text) {
  const svg = icon(`oly-${mood}`);
  svg.setAttribute('class', `oly ${mood}`);
  svg.setAttribute('viewBox', '170 140 270 290'); // amblemin 600x600 çiziminde harflerin kapladığı bölge
  svg.firstChild.setAttribute('x', 170); // <use> kendi kutusunu 0,0'a koyar; yüzü görünen bölgeye taşı
  svg.firstChild.setAttribute('y', 140);
  const thread = document.createElementNS(svg.namespaceURI, 'path');
  thread.setAttribute('d', OAL_THREAD);
  svg.prepend(thread);
  return h('div', { className: 'mascot' }, svg, h('p', { textContent: text }));
}
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Konu metni düz yazıdır; biçim yazımdaki düzenden çıkarılır:
// "Başlık:" ile biten satır + alt satırlar liste, "Terim: açıklama" kalın terim, "Örnek:" kutu, kısa eşitlik formül.
const LESSON_TERM = /^([^:.,]{1,38}): (.+)$/;
const LESSON_EXAMPLE = /^(Günlük örnek|Örnek|Çözüm|Example)/;
function lessonLine(tag, line) {
  const m = line.match(LESSON_TERM);
  const el = m ? h(tag, {}, h('strong', { textContent: `${m[1]}: ` }), m[2]) : h(tag, { textContent: line });
  if (line.length <= 48 && line.includes('=') && !line.endsWith('.')) el.className = 'formula';
  return el;
}
function lessonBlock(block) {
  const lines = block.split('\n');
  const parts = [];
  if (lines.length > 1 && lines[0].endsWith(':')) parts.push(h('h4', { textContent: lines.shift().slice(0, -1) }));
  // Uzun ilk satır giriş cümlesidir; kısa ise öbür satırlarla eş maddedir.
  else if (lines.length === 1 || lines[0].length > 90) parts.push(lessonLine('p', lines.shift()));
  if (lines.length) parts.push(h('ul', {}, ...lines.map((line) => lessonLine('li', line))));
  return h('div', { className: LESSON_EXAMPLE.test(block) ? 'example' : '' }, ...parts);
}

// Çubukta her soru bir dilim: doğru, yanlış ya da görüldü.
function mark(state) {
  if (state) run.marks[run.index] = state;
  $('quiz-bar').replaceChildren(segments(run.list.map((_, i) => run.marks[i] || (i === run.index ? 'now' : ''))));
}

function renderQuestion() {
  const q = run.list[run.index];
  const total = run.list.length;
  $('quiz-progress').textContent = t(run.lesson ? 'topicOf' : 'questionOf', { n: run.index + 1, total });
  mark();
  $('view-quiz').scrollTop = 0;
  const feedback = h('p', { className: 'feedback', hidden: true });
  const explain = h('div', { className: 'explain', hidden: true });
  const next = h('button', { type: 'button', className: 'primary', textContent: t(run.index + 1 < total ? (run.lesson ? 'nextTopic' : 'next') : 'finish'), hidden: true, onclick: nextQuestion });
  const reveal = (title) => {
    if (q.explain) {
      explain.replaceChildren(h('strong', { textContent: t(title) }), q.explain);
      explain.hidden = false;
    }
    next.hidden = false;
    next.focus();
  };
  const parts = [h('p', { className: 'quiz-q', textContent: q.q })];
  if (q.text) {
    parts.unshift(h('div', { className: 'lesson' }, h('h3', { textContent: q.title }), ...q.text.split('\n\n').map(lessonBlock)),
      mascot('idle', t(run.index ? 'lessonCheck' : 'olyHello')));
  }
  if (q.choices) {
    const buttons = q.choices.map((choice, i) => h('button', { type: 'button', className: 'choice' },
      h('span', { className: 'letter', textContent: LETTERS[i] }), h('span', { textContent: choice })));
    buttons.forEach((button, i) => {
      button.onclick = () => {
        for (const b of buttons) b.disabled = true;
        const ok = i === q.answer;
        buttons[q.answer].classList.add('right');
        if (ok) run.right++;
        else button.classList.add('wrong');
        buttons[q.answer].append(icon('check'));
        if (!ok) button.append(icon('close'));
        mark(ok ? 'right' : 'wrong');
        if (!run.lesson && !isTeacher()) api('/api/quiz/mistakes', { method: 'POST', json: { subject: run.subject, q: q.q, ok } }).catch(() => {});
        if (!run.lesson && !run.mistakes && !isTeacher()) saveResult(false);
        feedback.className = `feedback ${ok ? 'ok' : 'bad'}`;
        feedback.textContent = ok ? t('correct') : t('wrong', { letter: LETTERS[q.answer] });
        feedback.hidden = false;
        feedback.before(mascot(ok ? 'happy' : 'oops', pick(t(ok ? 'mascotRight' : 'mascotWrong').split('|'))));
        reveal('explanationTitle');
      };
    });
    parts.push(h('div', { className: 'choices' }, ...buttons));
  } else {
    // Açık uçlu: öğrenci cevabını yazar, sonra örnek cevapla kendisi karşılaştırır.
    parts.push(h('textarea', { rows: 3, maxLength: 2000, placeholder: t('yourAnswer'), ariaLabel: t('yourAnswer') }));
    const show = h('button', { type: 'button', textContent: t('showAnswer') });
    show.onclick = () => {
      show.hidden = true;
      run.open++;
      mark('done');
      reveal('modelAnswer');
    };
    parts.push(h('div', { className: 'quiz-actions' }, show));
  }
  const actions = h('div', { className: 'quiz-actions' });
  if (q.teacherId === me.id) {
    actions.append(h('span', { className: 'chip mine-tag', textContent: t('yourQuestion') }),
      h('button', { type: 'button', className: 'danger', textContent: t('delete'), onclick: () => deleteQuestion(q) }));
  }
  actions.append(next);
  $('quiz-card').replaceChildren(...parts, feedback, explain, actions);
}

function nextQuestion() {
  run.index++;
  if (run.index < run.list.length) return renderQuestion();
  mark();
  $('quiz-progress').textContent = '';
  const { multiple } = run;
  const result = h('div', { className: 'result' });
  const good = run.right * 2 >= multiple; // yarısı ve üstü; yalnızca açık uçlu sorular varsa da sevinir
  result.append(mascot(good ? 'happy' : 'idle', t(run.lesson ? 'mascotDone' : good ? 'mascotTestGood' : 'mascotTestLow')));
  if (multiple) {
    result.append(h('p', { className: 'score', textContent: `${run.right}/${multiple}` }),
      h('p', { textContent: t('resultScore', { right: run.right, total: multiple }) }));
  }
  if (run.open) result.append(h('p', { className: 'hint', textContent: t('resultOpen', { count: run.open }) }));
  const { subject, unit, all, lesson, mistakes } = run;
  if (mistakes) {
    result.append(h('div', { className: 'quiz-actions' }, h('button', { type: 'button', className: 'primary', textContent: t('backToMistakes'), onclick: endQuiz })));
    return $('quiz-card').replaceChildren(result);
  }
  if (multiple && !isTeacher() && !lesson) saveResult(true);
  result.append(h('div', { className: 'quiz-actions' },
    h('button', { type: 'button', textContent: t('backToUnits'), onclick: endQuiz }),
    lesson ? h('button', { type: 'button', textContent: t('tryAgain'), onclick: () => startQuiz(subject, unit, all, true) }) : '',
    h('button', { type: 'button', className: 'primary', textContent: t(lesson ? 'unitTest' : 'tryAgain'),
      onclick: () => (lesson ? openUnit(subject, unit) : startQuiz(subject, unit, all)) })));
  $('quiz-card').replaceChildren(result);
}

async function deleteQuestion(q) {
  if (!confirm(t('deleteQuestionConfirm'))) return;
  try {
    await api(`/api/quiz/${q.id}`, { method: 'DELETE' });
  } catch (err) {
    $('quiz-error').textContent = err.message;
  }
  endQuiz();
}

// Doğru şık seçeneği, yalnızca doldurulmuş şıklar arasından seçilebilir.
function updateAnswerOptions() {
  const form = $('question-form');
  const filled = [...form.querySelectorAll('[name=choice]')].map((input, i) => [input.value.trim(), i]).filter(([v]) => v);
  const select = form.elements.answer;
  const previous = select.value;
  select.replaceChildren(...filled.map(([, i]) => h('option', { value: i, textContent: LETTERS[i] })));
  if (filled.some(([, i]) => String(i) === previous)) select.value = previous;
  $('answer-field').hidden = !filled.length;
  form.elements.explain.required = !filled.length;
}
$('question-form').addEventListener('input', (e) => { if (e.target.name === 'choice') updateAnswerOptions(); });

// Ünite önerileri seçilen derse göre değişir; öğretmen listede olmayan bir ünite de yazabilir.
function fillUnitList() {
  const subject = quiz?.subjects.find((s) => s.subject === $('question-form').elements.subject.value.trim());
  $('quiz-unit-list').replaceChildren(...(subject?.units || []).map((u) => h('option', { value: u.name })));
}
$('question-form').elements.subject.addEventListener('input', fillUnitList);

function openQuestionDialog() {
  if (!quiz) return;
  const form = $('question-form');
  form.reset();
  formError(form, '');
  $('question-grade').textContent = t('questionForGrade', { grade: quiz.grade });
  const subjects = [...new Set([...quiz.subjects.map((s) => s.subject), ...SUBJECTS])];
  $('quiz-subject-list').replaceChildren(...subjects.map((s) => h('option', { value: s })));
  form.elements.subject.value = openSubject || '';
  fillUnitList();
  updateAnswerOptions();
  $('question-dialog').showModal();
}
$('new-question').onclick = openQuestionDialog;
$('new-question-unit').onclick = openQuestionDialog;

onSubmit($('question-form'), async (e) => {
  const form = e.target;
  const f = form.elements;
  // Arada boş şık bırakıldıysa şıklar sıkıştırılır; doğru cevap aynı metni göstermeye devam eder.
  const kept = [...form.querySelectorAll('[name=choice]')].map((input, i) => [input.value.trim(), i]).filter(([v]) => v);
  const json = { grade: quiz.grade, subject: f.subject.value, unit: f.unit.value, q: f.q.value, explain: f.explain.value };
  if (kept.length) {
    json.choices = kept.map(([v]) => v);
    json.answer = kept.findIndex(([, i]) => i === Number(f.answer.value));
  }
  try {
    await api('/api/quiz', { method: 'POST', json });
    $('question-dialog').close();
    loadQuiz(quiz.grade);
  } catch (err) {
    formError(form, err.message);
  }
});

// ---- Gelişim notları
let notes = [];

async function loadNotes() {
  $('notes-help').textContent = t(isTeacher() ? 'notesHelpTeacher' : 'notesHelpStudent');
  try {
    notes = await api('/api/notes');
    $('notes-error').textContent = '';
    $('notes-list').replaceChildren(...notes.map(noteEl));
    $('no-notes').hidden = notes.length > 0;
  } catch (err) {
    $('notes-error').textContent = err.message;
  }
}

function noteEl(n) {
  const who = isTeacher() ? [n.studentName, n.className].filter(Boolean).join(' · ') : n.teacherName;
  const date = new Date(n.at).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
  return h('li', { className: `item lvl${n.level}` },
    subjectTile(n.subject),
    h('div', { className: 'item-main' },
      h('p', { className: 'item-title', textContent: n.subject }),
      h('p', { className: 'item-sub', textContent: `${who} · ${date}` }),
      h('p', { className: 'level-text' }, segments([1, 2, 3, 4].map((i) => (i <= n.level ? 'lvl' : ''))), t(`level${n.level}`)),
      h('p', { className: 'item-body', textContent: n.body })),
    n.teacherId === me.id ? deleteButton(() => deleteNote(n)) : '');
}

async function deleteNote(n) {
  if (!confirm(t('deleteNoteConfirm'))) return;
  try {
    await api(`/api/notes/${n.id}`, { method: 'DELETE' });
    loadNotes();
  } catch (err) {
    $('notes-error').textContent = err.message;
  }
}

// Öğrenci listesi sınıf grubunun üyelerinden gelir.
function fillStudents() {
  const form = $('note-form');
  const convo = convos.find((c) => c.classId === Number(form.elements.classId.value));
  const students = (convo?.members || []).filter((m) => m.role === 'student').sort((a, z) => a.name.localeCompare(z.name, locale()));
  form.elements.studentId.replaceChildren(...students.map((s) => h('option', { value: s.id, textContent: s.name })));
  $('no-students').hidden = students.length > 0;
}
$('note-form').elements.classId.addEventListener('change', fillStudents);

$('new-note').onclick = async () => {
  const form = $('note-form');
  form.reset();
  formError(form, '');
  await loadConvos().catch(() => {}); // yeni katılan öğrenciler de listede olsun
  classOptions(form.elements.classId);
  fillStudents();
  $('note-dialog').showModal();
};

onSubmit($('note-form'), async (e) => {
  const form = e.target;
  const f = form.elements;
  try {
    await api('/api/notes', {
      method: 'POST',
      json: { studentId: Number(f.studentId.value), subject: f.subject.value, level: Number(f.level.value), body: f.body.value },
    });
    $('note-dialog').close();
    loadNotes();
  } catch (err) {
    formError(form, err.message);
  }
});

// ---- Görünüm: tema, renk, sohbet arka planı ve yazı boyutu bu cihazda saklanır (look.js).
function applyWall() {
  let photo = null;
  try {
    photo = localStorage.getItem(WALL_KEY);
  } catch {}
  if (look.wall === 'photo' && !photo) look.wall = 'school';
  const chat = $('chat-open');
  chat.classList.remove(...[...chat.classList].filter((c) => c.startsWith('wall-')));
  chat.classList.add(`wall-${look.wall}`);
  for (const el of [chat, $('wall-photo-tile')]) {
    if (photo) el.style.setProperty('--wall-photo', `url("${photo}")`);
    else el.style.removeProperty('--wall-photo');
  }
  $('wall-photo-tile').hidden = !photo;
}

function openLook() {
  const form = $('look-form');
  for (const name of ['theme', 'accent', 'wall', 'size']) form.elements[name].value = look[name];
  $('look-error').textContent = '';
  $('look-dialog').showModal();
}
$('open-look').onclick = openLook;
$('profile-look').onclick = () => {
  $('profile-dialog').close();
  openLook();
};

$('look-form').addEventListener('change', (e) => {
  const { name, value } = e.target;
  if (!['theme', 'accent', 'wall', 'size'].includes(name)) return;
  look[name] = value;
  saveLook();
  applyRootLook();
  applyWall();
});

// Fotoğraf küçültülüp yalnızca bu telefonda saklanır; sunucuya gönderilmez.
$('wall-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  $('look-error').textContent = '';
  try {
    const blob = await shrink(file, 1280, 0.8);
    const url = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    localStorage.setItem(WALL_KEY, url);
  } catch {
    $('look-error').textContent = t('wallPhotoFailed');
    return;
  }
  look.wall = 'photo';
  saveLook();
  applyWall();
  $('look-form').elements.wall.value = 'photo';
});

// ---- EDUCOM ETA: tahtadaki kodu yazan kişi bir ders saati boyunca o tahtaya dosya gönderir.
const MAX_BOARD_FILE = 50 * 1024 * 1024; // sunucudaki sınırla aynı

function renderBoard(pair) {
  const paired = Boolean(pair.board);
  $('board-pair').hidden = paired;
  $('board-paired').hidden = !paired;
  $('board-connect').hidden = paired;
  $('board-disconnect').hidden = !paired;
  $('board-form').elements.code.required = !paired;
  if (paired) $('board-status').textContent = t('boardConnected', { board: pair.board, time: clock(pair.expires) });
}

$('open-board').onclick = async () => {
  const form = $('board-form');
  form.reset();
  formError(form, '');
  $('board-result').textContent = '';
  renderBoard({});
  $('board-dialog').showModal();
  try {
    renderBoard(await api('/api/board/pair'));
  } catch (err) {
    formError(form, err.message);
  }
};

onSubmit($('board-form'), async (e) => {
  const form = e.target;
  formError(form, '');
  try {
    renderBoard(await api('/api/board/pair', { method: 'POST', json: { code: form.elements.code.value } }));
  } catch (err) {
    formError(form, err.message);
  }
});

$('board-disconnect').onclick = async () => {
  try {
    await api('/api/board/pair', { method: 'DELETE' });
    renderBoard({});
  } catch (err) {
    formError($('board-form'), err.message);
  }
};

// Fotoğraf küçültülmeden gider: tahtada tam boyutta görünsün.
$('board-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const form = $('board-form');
  formError(form, '');
  if (file.size > MAX_BOARD_FILE) return formError(form, t('boardFileTooLarge'));
  $('board-result').textContent = t('sendingFile');
  try {
    const sent = await api(`/api/board/files?${new URLSearchParams({ name: file.name })}`, { method: 'POST', body: file });
    $('board-result').textContent = t('boardSent', { name: sent.name });
  } catch (err) {
    $('board-result').textContent = '';
    formError(form, err.message);
    if (err.message === t('err.boardNotPaired')) renderBoard({});
  }
});

// ---- Profil
$('open-profile').onclick = () => {
  const form = $('profile-form');
  form.reset();
  formError(form, '');
  $('delete-error').textContent = '';
  form.querySelector('.danger-zone').open = false;
  form.elements.name.value = me.name;
  $('profile-username').textContent = `@${me.username}`;
  $('profile-role').replaceChildren(h('span', { className: 'chip', textContent: t(me.role) }),
    ...me.classes.map((c) => h('span', { className: 'chip', textContent: c.name })));
  $('profile-dialog').showModal();
};

onSubmit($('profile-form'), async (e) => {
  const form = e.target;
  const json = { name: form.elements.name.value };
  if (form.elements.newPassword.value) {
    json.newPassword = form.elements.newPassword.value;
    json.currentPassword = form.elements.currentPassword.value;
  }
  try {
    me = await api('/api/me', { method: 'PATCH', json });
    renderMe();
    $('profile-dialog').close();
    await loadConvos();
  } catch (err) {
    formError(form, err.message);
  }
});

$('logout').onclick = async () => {
  try {
    await disablePush().catch((err) => console.error(err));
    await api('/api/logout', { method: 'POST' });
    $('profile-dialog').close();
    showAuth();
  } catch (err) {
    formError($('profile-form'), err.message);
  }
};

$('delete-account').onclick = async () => {
  $('delete-error').textContent = '';
  if (!confirm(t('deleteConfirm'))) return;
  try {
    await api('/api/me', { method: 'DELETE', json: { password: $('delete-password').value } });
  } catch (err) {
    $('delete-error').textContent = err.message;
    return;
  }
  // Sunucu bildirim kaydını zaten sildi; telefondaki abonelik de kapansın.
  await pushSubscription().then((s) => s?.unsubscribe()).catch(() => {});
  $('profile-dialog').close();
  showAuth();
};

// ---- Dil
for (const button of document.querySelectorAll('.lang-toggle')) {
  button.onclick = () => {
    setLang(lang === 'en' ? 'tr' : 'en');
    translatePage();
    for (const error of document.querySelectorAll('.error')) error.textContent = '';
    if (!me) return;
    renderConvos();
    if (current) openConvo(current);
    if (tab !== 'chats') showTab(tab);
    if (quiz && !run) renderSubjects();
    // Bildirim yazısı da yeni dile geçsin.
    if (pushSupported && Notification.permission === 'granted') subscribePush().catch((err) => console.error(err));
  };
}

// ---- Başlangıç
translatePage();
applyWall();
$('subjects').replaceChildren(...SUBJECTS.map((s) => h('option', { value: s })));
updateSendButtons();
fetch('/api/me')
  .then((res) => (res.ok ? res.json() : null))
  .catch(() => null)
  .then((user) => (user ? showApp(user) : showAuth()));
