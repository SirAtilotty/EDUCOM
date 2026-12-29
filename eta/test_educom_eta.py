"""Tahta uygulamasının güvenlik açısından önemli kısmı: gelen adlar masaüstü klasöründen dışarı yazamaz."""
import http.client
import tempfile
import threading
import unittest
from pathlib import Path

from educom_eta import FOLDER, ICON_SVG, run_loop, safe_part, target_path


class SafeNames(unittest.TestCase):
    def test_yol_parcalari_atilir(self):
        for bad in ("..", ". ..", "../..", "/", "\\", ".", "  .. ", "\x00"):
            self.assertEqual(safe_part(bad), "dosya", repr(bad))
        self.assertEqual(safe_part("../../etc/passwd"), "etcpasswd")
        self.assertEqual(safe_part(".gizli"), "gizli")
        self.assertEqual(safe_part("Ali Yılmaz (ali)"), "Ali Yılmaz (ali)")

    def test_dosya_her_zaman_kendi_klasorune_iner(self):
        with tempfile.TemporaryDirectory() as d:
            root = (Path(d) / FOLDER).resolve()
            for sender, name in [("..", "a.pdf"), ("../../x", "../../b.pdf"), ("Ali", "/etc/c.pdf"), (". ..", "..sunum.pdf")]:
                path = target_path(d, sender, name).resolve()
                self.assertEqual(path.parent.parent, root, (sender, name))

    def test_izinsiz_tur_reddedilir(self):
        for name in ("sunum.desktop", "kur.sh", "sunum", "x.pdf.exe", ".pdf", ". ...pdf"):
            with self.assertRaises(ValueError, msg=name):
                target_path("/tmp", "Ali", name)

    def test_ayni_ad_ezilmez(self):
        with tempfile.TemporaryDirectory() as d:
            first = target_path(d, "Ali", "sunum.pptx")
            first.parent.mkdir(parents=True)
            first.write_bytes(b"1")
            self.assertEqual(target_path(d, "Ali", "sunum.pptx").name, "sunum (2).pptx")

    def test_yarida_kesilen_indirme_donguyu_durdurmaz(self):
        stop, errors = threading.Event(), []

        class Kopuk:
            def status(self):
                raise http.client.IncompleteRead(b"")

        def on_error(e):
            errors.append(e)
            stop.set()

        run_loop(Kopuk(), "/tmp", None, None, on_error, stop)
        self.assertEqual(len(errors), 1)

    def test_logo_educom_ile_ayni(self):
        logo = Path(__file__).resolve().parent.parent / "public" / "icon.svg"
        self.assertEqual(ICON_SVG, logo.read_text(encoding="utf-8").strip())


if __name__ == "__main__":
    unittest.main()
