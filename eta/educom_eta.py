#!/usr/bin/env python3
"""EDUCOM ETA: telefondan gönderilen dosyaları akıllı tahtanın masaüstüne kaydeder.

Tahta ekranında 6 haneli bir kod gösterir. Öğrenci telefonundaki EDUCOM'da "Tahtaya gönder"e
dokunup bu kodu yazar ve dosyasını seçer. Dosya Masaüstü/EDUCOM ETA/<gönderen>/ içine iner;
kendiliğinden açılmaz.

Sunucuda tahtayı kaydet:     node server.js board add 10-B
Tahtada bir kez kur:          python3 educom_eta.py kur <sunucu-adresi> <anahtar>
Kurulumdan sonra terminal gerekmez: öğrenci masaüstündeki «EDUCOM ETA» simgesine dokunur, kodu girer,
dosyasını gönderir ve çarpıyla kapatır.
(GTK yoksa ya da --konsol verilirse terminalde çalışır.)

Yalnızca Python'un kendi kütüphanesi ve Pardus'ta hazır gelen GTK 3 kullanılır.
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import urllib.request
from pathlib import Path

CONFIG_HOME = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config")
CONFIG = CONFIG_HOME / "educom-eta" / "ayar.json"
DATA_HOME = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share")
INSTALLED = DATA_HOME / "educom-eta" / "educom_eta.py"
APP_ID = "dev.siratilotty.EducomEta"
# Menü dosyasının adı uygulama kimliğiyle aynı: görev çubuğu pencereyi bu adla eşleyip logoyu gösterir.
MENU = DATA_HOME / "applications" / f"{APP_ID}.desktop"
ICON = INSTALLED.parent / "educom-eta.svg"
# EDUCOM'un logosu (public/icon.svg ile aynı, test bunu denetler). Tahtaya tek dosya gitsin diye burada duruyor.
ICON_SVG = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#70449c"/><path fill="#c3abe1" d="M232 104h176a48 48 0 0 1 48 48v100a48 48 0 0 1-48 48h-6l6 52-58-52H232a48 48 0 0 1-48-48V152a48 48 0 0 1 48-48z"/><path fill="#fff" d="M104 196h184a52 52 0 0 1 52 52v104a52 52 0 0 1-52 52H170l-72 58 10-58h-4a52 52 0 0 1-52-52V248a52 52 0 0 1 52-52z"/><path fill="#70449c" d="M142 300v36c0 14 24 25 54 25s54-11 54-25v-36z"/><path fill="#70449c" stroke="#fff" stroke-width="9" stroke-linejoin="round" d="M196 246l90 38-90 38-90-38z"/><path fill="none" stroke="#70449c" stroke-width="8" stroke-linecap="round" d="M268 296v36"/><rect x="260" y="328" width="16" height="26" rx="5" fill="#70449c"/></svg>'''
FOLDER = "EDUCOM ETA"
POLL = 3  # saniye; tahta sunucuya kendisi sorar, FATİH ağında tahtaya dışarıdan ulaşılamaz
# Sunucu da yalnızca bunları kabul eder; burada ikinci kez denetlenir. Çalıştırılabilir dosya masaüstüne inmez.
ALLOWED = {"pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "jpg", "png", "gif", "webp"}


def safe_part(text, fallback="dosya"):
    """Gelen adı tek bir klasör ya da dosya adına indirger: yol ayırıcı, denetim karakteri, baştaki ve sondaki nokta kalmaz."""
    text = re.sub(r"[\x00-\x1f\x7f/\\]", "", str(text)).strip(" .")
    return text[:100].strip(" .") or fallback


def target_path(desktop, sender, name):
    """Dosyanın yazılacağı yol. Aynı adda dosya varsa sonuna (2), (3)... eklenir, eski dosya ezilmez."""
    stem, dot, ext = safe_part(name).rpartition(".")
    if not dot or not stem or ext.lower() not in ALLOWED:
        raise ValueError(f"izin verilmeyen dosya: {name!r}")
    folder = Path(desktop) / FOLDER / safe_part(sender, "bilinmeyen")
    path = folder / f"{stem}.{ext}"
    n = 2
    while path.exists():
        path = folder / f"{stem} ({n}).{ext}"
        n += 1
    return path


def desktop_dir():
    """Masaüstü klasörü: Türkçe Pardus'ta ~/Masaüstü, İngilizcede ~/Desktop. xdg-user-dir hangisi olduğunu söyler."""
    try:
        out = subprocess.run(["xdg-user-dir", "DESKTOP"], capture_output=True, text=True, timeout=5).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        out = ""
    candidates = [Path(out)] if out and Path(out) != Path.home() else []
    candidates += [Path.home() / "Masaüstü", Path.home() / "Desktop"]
    return next((p for p in candidates if p.is_dir()), candidates[0])


class Client:
    def __init__(self, server, token):
        self.server = server.rstrip("/")
        self.token = token

    def request(self, path, method="GET"):
        req = urllib.request.Request(self.server + path, method=method, headers={"Authorization": f"Bearer {self.token}"})
        return urllib.request.urlopen(req, timeout=60)

    def status(self):
        with self.request("/api/board") as r:
            return json.load(r)

    def save(self, item, desktop):
        """Dosyayı önce gizli bir geçici adla yazar, bitince asıl adına taşır; ancak ondan sonra sunucudan sildirir."""
        url = f"/api/board/files/{int(item['id'])}"
        path = target_path(desktop, item["sender"], item["name"])
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_name(f".{path.name}.part")
        try:
            with self.request(url) as r, open(part, "wb") as f:
                shutil.copyfileobj(r, f)
            os.chmod(part, 0o644)
            part.rename(path)
        except BaseException:
            part.unlink(missing_ok=True)
            raise
        # shortcut: silme isteği ağ hatasıyla düşerse dosya sonraki turda "(2)" adıyla bir kez daha iner; sık olursa sunucuya tekrar koruması ekle.
        self.request(url, "DELETE").close()
        return path

    def drop(self, item):
        self.request(f"/api/board/files/{int(item['id'])}", "DELETE").close()


def poll_once(client, desktop, on_saved):
    """Bir tur: kodu ve bekleyen dosyaları al, dosyaları kaydet. Sunucunun cevabını döner."""
    data = client.status()
    for item in data["files"]:
        try:
            path = client.save(item, desktop)
        except ValueError:
            client.drop(item)  # türü izinli değil: indirmeden sil, her turda yeniden denenmesin
            continue
        on_saved(item, path)
    return data


def run_loop(client, desktop, on_status, on_saved, on_error, stop):
    delay = POLL
    while not stop.is_set():
        try:
            on_status(poll_once(client, desktop, on_saved))
            delay = POLL
        except Exception as e:  # her hata: döngü ölürse pencere açık kalır ama dosya gelmez (ör. yarıda kesilen indirme OSError değildir)
            on_error(e)
            delay = min(delay * 2, 60)
        stop.wait(delay)


def error_text(e):
    if getattr(e, "code", None) == 401:
        return "Bu tahta sunucuda kayıtlı değil. Yöneticiye haber ver."
    return "Sunucuya ulaşılamıyor, yeniden deneniyor…"


def notify(item, path):
    try:
        subprocess.Popen(["notify-send", "EDUCOM ETA", f"{item['sender']}: {path.name}"])
    except OSError:
        pass  # bildirim aracı yoksa pencere yine gösterir


def run_console(client, desktop):
    last = {}

    def on_status(data):
        if data["code"] != last.get("code"):
            last["code"] = data["code"]
            print(f"{data['name']} · kod: {data['code']}", flush=True)

    def on_saved(item, path):
        print(f"Kaydedildi: {path}", flush=True)

    run_loop(client, desktop, on_status, on_saved, lambda e: print(error_text(e), file=sys.stderr, flush=True), threading.Event())


def run_gui(client, desktop):
    import gi
    gi.require_version("Gtk", "3.0")
    from gi.repository import GLib, Gtk

    if not Gtk.init_check(sys.argv)[0]:
        raise ImportError("ekran yok")
    # Tek kopya: menüden yeniden açılınca ikinci program başlamaz, çalışan pencere öne gelir.
    # İki kopya aynı tahtayı dinleseydi her dosya iki kez inerdi.
    app = Gtk.Application(application_id=APP_ID)

    def activate(app):
        if app.get_windows():
            win = app.get_windows()[0]
            win.deiconify()
            win.present()
            return
        win = Gtk.ApplicationWindow(application=app, title="EDUCOM ETA")
        if ICON.exists():
            win.set_icon_from_file(str(ICON))
        win.set_default_size(560, 420)
        box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=14, margin=28)
        title = Gtk.Label()
        hint = Gtk.Label(label="Telefonunda EDUCOM'u aç, «Tahtaya gönder»e dokun ve bu kodu yaz:")
        hint.set_line_wrap(True)
        code = Gtk.Label(label="…")
        state = Gtk.Label()
        recent = Gtk.Label()
        recent.set_line_wrap(True)
        button = Gtk.Button(label="Gelen dosyalar klasörünü aç")
        button.connect("clicked", lambda *_: subprocess.Popen(["xdg-open", str(desktop / FOLDER)]))
        for widget in (title, hint, code, state, recent, button):
            box.pack_start(widget, False, False, 0)
        win.add(box)
        received = []

        def on_status(data):
            title.set_markup(f"<big><b>{GLib.markup_escape_text(data['name'])}</b></big>")
            c = data["code"]
            code.set_markup(f'<span font_desc="monospace bold 72">{c[:3]} {c[3:]}</span>')
            state.set_text("")

        def on_saved(item, path):
            received.insert(0, f"{item['sender']}: {path.name}")
            del received[5:]
            recent.set_text("Son gelenler:\n" + "\n".join(received))
            notify(item, path)

        def on_error(e):
            code.set_text("…")
            state.set_text(error_text(e))

        # Ağ işleri arka planda; pencereyi yalnızca GTK'nın kendi döngüsü günceller.
        ui = lambda fn: lambda *a: GLib.idle_add(fn, *a)
        stop = threading.Event()
        threading.Thread(target=run_loop, args=(client, desktop, ui(on_status), ui(on_saved), ui(on_error), stop), daemon=True).start()
        # Çarpı uygulamayı tamamen kapatır (Atilotty'nin kararı). Gelen dosyalar sunucuda bekler,
        # uygulama yeniden açılınca iner.
        win.show_all()

    app.connect("activate", activate)
    app.run(None)


def setup(server, token):
    if not re.match(r"^https?://", server) or not re.fullmatch(r"[0-9a-f]{64}", token):
        sys.exit("Kullanım: python3 educom_eta.py kur https://sunucu-adresi ANAHTAR (anahtar: node server.js board add <ad>)")
    try:
        name = Client(server, token).status()["name"]
    except (OSError, ValueError, KeyError) as e:
        reason = error_text(e) if getattr(e, "code", None) == 401 else e
        sys.exit(f"Kurulamadı, {server} adresine bağlanılamadı: {reason}")
    CONFIG.parent.mkdir(parents=True, exist_ok=True)
    CONFIG.touch(mode=0o600)
    CONFIG.write_text(json.dumps({"server": server, "token": token}))
    os.chmod(CONFIG, 0o600)  # anahtar başka kullanıcılarca okunmasın
    INSTALLED.parent.mkdir(parents=True, exist_ok=True)
    if Path(__file__).resolve() != INSTALLED.resolve():
        shutil.copy(__file__, INSTALLED)
    ICON.write_text(ICON_SVG)
    entry = (
        "[Desktop Entry]\nType=Application\nName=EDUCOM ETA\nComment=Telefondan gelen dosyaları masaüstüne kaydeder\n"
        f'Exec=python3 "{INSTALLED}"\nIcon={ICON}\nTerminal=false\nCategories=Education;\n'
    )
    launcher = desktop_dir() / "educom-eta.desktop"
    for path, mode in ((MENU, 0o644), (launcher, 0o755)):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(entry)
        os.chmod(path, mode)
    # Masaüstündeki simge tek dokunuşla açılsın, "güvenilmeyen uygulama" uyarısı çıkmasın:
    # KDE çalıştırma iznine, GNOME "trusted" işaretine, XFCE dosyanın sağlama toplamına bakar.
    digest = hashlib.sha256(launcher.read_bytes()).hexdigest()
    for key, value in (("metadata::trusted", "true"), ("metadata::xfce-exe-checksum", digest)):
        try:
            subprocess.run(["gio", "set", "-t", "string", str(launcher), key, value], stderr=subprocess.DEVNULL, check=False)
        except OSError:
            pass  # gio yoksa simge yine çalışır, yalnızca ilk açılışta onay sorulabilir
    # Kurulum çalıştı mı hemen görülsün: uygulama açılır, terminal kapatılabilir.
    subprocess.Popen(["python3", str(INSTALLED)], start_new_session=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"Kuruldu: {name}. EDUCOM ETA açıldı. Masaüstündeki «EDUCOM ETA» simgesiyle açılır, çarpıyla kapanır.")


def main(argv):
    if argv[:1] == ["kur"]:
        if len(argv) != 3:
            sys.exit("Kullanım: python3 educom_eta.py kur https://sunucu-adresi ANAHTAR")
        return setup(argv[1], argv[2])
    if not CONFIG.exists():
        sys.exit("Önce kur: python3 educom_eta.py kur https://sunucu-adresi ANAHTAR")
    cfg = json.loads(CONFIG.read_text())
    client = Client(cfg["server"], cfg["token"])
    desktop = desktop_dir()
    (desktop / FOLDER).mkdir(parents=True, exist_ok=True)
    if "--konsol" not in argv:
        try:
            return run_gui(client, desktop)
        except (ImportError, ValueError):  # GTK kurulu değil ya da ekran yok
            print("Pencere açılamadı, terminalde çalışıyor.", file=sys.stderr)
    run_console(client, desktop)


if __name__ == "__main__":
    main(sys.argv[1:])
