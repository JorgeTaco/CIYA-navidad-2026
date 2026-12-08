import os
from pathlib import Path
from runpy import run_path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest


REPO = Path(__file__).resolve().parents[2]
CONFIGURED_SECRET = "a" * 64


class MailWorkerTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        workspace = Path(directory.name)
        self.script = workspace / "scripts/setup-mail-worker.sh"
        self.script.parent.mkdir()
        shutil.copyfile(REPO / "scripts/setup-mail-worker.sh", self.script)
        self.commands = workspace / "commands"
        cli = workspace / "supabase"
        cli.write_text(
            """#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$MOCK_COMMANDS"
if [[ ${MOCK_FAIL:-} == status ]]; then exit 78; fi
case "$1 $2 ${!#}" in
  "db query select valor"*) printf 'valor\\n%s\\n' "$MOCK_WORKER_SECRET" ;;
  "db query select"*) printf 'estado\\ncorrecto\\n' ;;
  "secrets list"*)
    [[ "$*" != *"--output table"* ]] || exit 1
    printf ' NAME │ DIGEST \\n CIYA_WORKER_SECRET │ private-digest \\n BREVO_API_KEY │ provider-digest \\n' ;;
  "secrets set"*) [[ ${MOCK_FAIL:-} != edge ]] ;;
esac
""",
            encoding="utf8",
        )
        cli.chmod(0o700)
        self.env = {
            "PATH": str(workspace) + os.pathsep + os.environ["PATH"],
            "MOCK_COMMANDS": str(self.commands),
            "MOCK_WORKER_SECRET": CONFIGURED_SECRET,
        }

    def run_worker(self, *arguments, failure=""):
        return subprocess.run(
            ["bash", self.script, *arguments],
            env={**self.env, "MOCK_FAIL": failure},
            capture_output=True,
            text=True,
            check=False,
        )

    def test_status_reports_cli_failures(self):
        result = self.run_worker("--status", failure="status")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("No se pudieron consultar", result.stderr)
        self.assertNotIn("Sin secretos", result.stdout)

    def test_status_displays_names_without_digests_or_values(self):
        result = self.run_worker("--status")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("\nCIYA_WORKER_SECRET\nBREVO_API_KEY\n", result.stdout)
        self.assertNotIn("digest", result.stdout + result.stderr)
        self.assertNotIn(CONFIGURED_SECRET, result.stdout + result.stderr)

    def test_apply_reuses_configured_key_and_does_not_unschedule_cron(self):
        result = self.run_worker("--apply")
        self.assertEqual(result.returncode, 0, result.stderr)
        commands = self.commands.read_text(encoding="utf8")
        self.assertIn("on conflict (clave) do nothing", commands)
        self.assertIn(f"secrets set CIYA_WORKER_SECRET={CONFIGURED_SECRET}", commands)
        self.assertIn("cron.alter_job", commands)
        self.assertNotIn("cron.unschedule", commands)
        self.assertNotIn(CONFIGURED_SECRET, result.stdout + result.stderr)

    def test_apply_stops_before_cron_if_edge_rejects_the_key(self):
        result = self.run_worker("--apply", failure="edge")
        self.assertNotEqual(result.returncode, 0)
        commands = self.commands.read_text(encoding="utf8")
        self.assertIn("secrets set", commands)
        self.assertNotIn("cron.alter_job", commands)
        self.assertNotIn("Trabajador configurado", result.stdout)


class StructureTests(unittest.TestCase):
    def check_structure(self, root):
        main = run_path(str(REPO / "tools/check-structure.py"))["main"]
        main.__globals__["ROOT"] = root
        main()

    def test_missing_site_directory_fails(self):
        with TemporaryDirectory() as directory:
            with self.assertRaisesRegex(SystemExit, "Falta el directorio del sitio"):
                self.check_structure(Path(directory) / "web")

    def test_missing_required_pages_fail(self):
        with TemporaryDirectory() as directory:
            with self.assertRaisesRegex(SystemExit, "Faltan páginas requeridas.*escenario.html"):
                self.check_structure(Path(directory))
