#!/usr/bin/env python3
"""Exercise the CI retry policy without Gradle, network or real delays."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


RATE_LIMIT = "Could not GET 'https://repo.maven.apache.org/maven2/test/test.pom'. Received status code 429 from server: Too Many Requests"
WRAPPER = Path(__file__).with_name("ci-android-assemble.sh")


class AndroidAssembleTest(unittest.TestCase):
    def run_build(self, attempts):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "scripts").mkdir()
            (root / "android/app/build/outputs/apk/debug").mkdir(parents=True)
            (root / "bin").mkdir()
            shutil.copyfile(WRAPPER, root / "scripts/ci-android-assemble.sh")
            (root / "attempts.json").write_text(json.dumps(attempts))
            fake_gradle = root / "android/gradlew"
            fake_gradle.write_text('''#!/usr/bin/env python3
import json, pathlib, sys
root = pathlib.Path('..')
count = root / 'calls'
n = int(count.read_text()) if count.exists() else 0
count.write_text(str(n+1))
assert sys.argv[1:] == [':app:assembleDebug', '--no-daemon', '--max-workers=2', '--no-build-cache', '--console=plain']
apk = pathlib.Path('app/build/outputs/apk/debug/app-debug.apk')
assert not apk.exists(), 'stale APK must be removed before every attempt'
attempt = json.loads((root / 'attempts.json').read_text())[n]
apk.write_text('fake output, possibly incomplete')
print(attempt[1], file=sys.stderr)
sys.exit(attempt[0])
''')
            fake_gradle.chmod(0o755)
            fake_sleep = root / "bin/sleep"
            fake_sleep.write_text('#!/bin/bash\nprintf "%s\\n" "$1" >> ../sleeps\n')
            fake_sleep.chmod(0o755)
            (root / "android/app/build/outputs/apk/debug/app-debug.apk").write_text("stale")
            result = subprocess.run(
                ["bash", str(root / "scripts/ci-android-assemble.sh")],
                cwd=root, env={**os.environ, "PATH": f"{root / 'bin'}:{os.environ['PATH']}"},
                capture_output=True, text=True, timeout=10,
            )
            sleeps = root / "sleeps"
            delays = [int(x) for x in sleeps.read_text().splitlines()] if sleeps.exists() else []
            return result.returncode, int((root / "calls").read_text()), delays, (root / "android-build.log").read_text()

    def test_success_no_retry(self):
        code, calls, delays, log = self.run_build([(0, "BUILD SUCCESSFUL")])
        self.assertEqual((code, calls, delays), (0, 1, []))
        self.assertIn("BUILD SUCCESSFUL", log)

    def test_maven_rate_limit_then_success(self):
        code, calls, delays, log = self.run_build([(1, RATE_LIMIT), (0, "BUILD SUCCESSFUL")])
        self.assertEqual((code, calls), (0, 2))
        self.assertEqual(len(delays), 1)
        self.assertIn(delays[0], range(30, 40))
        self.assertIn(RATE_LIMIT, log)
        self.assertIn("BUILD SUCCESSFUL", log)

    def test_head_rate_limit_and_two_retries(self):
        code, calls, delays, _ = self.run_build([(1, RATE_LIMIT.replace("GET", "HEAD")), (1, RATE_LIMIT), (0, "OK")])
        self.assertEqual((code, calls), (0, 3))
        self.assertEqual(len(delays), 2)
        self.assertIn(delays[0], range(30, 40))
        self.assertIn(delays[1], range(60, 70))

    def test_persistent_rate_limit_fails_with_last_exit_status(self):
        code, calls, delays, log = self.run_build([(1, RATE_LIMIT), (1, RATE_LIMIT), (7, RATE_LIMIT)])
        self.assertEqual((code, calls, len(delays)), (7, 3, 2))
        self.assertEqual(log.count(RATE_LIMIT), 3)

    def test_compiler_failure_no_retry(self):
        code, calls, delays, log = self.run_build([(2, "Java compilation error")])
        self.assertEqual((code, calls, delays), (2, 1, []))
        self.assertIn("Java compilation error", log)

    def test_unrelated_429_no_retry(self):
        code, calls, delays, _ = self.run_build([(3, RATE_LIMIT.replace("repo.maven.apache.org", "other.example"))])
        self.assertEqual((code, calls, delays), (3, 1, []))

    def test_other_http_error_no_retry(self):
        code, calls, delays, _ = self.run_build([(4, RATE_LIMIT.replace("429", "403"))])
        self.assertEqual((code, calls, delays), (4, 1, []))

    def test_previous_attempt_cannot_trigger_retry(self):
        code, calls, delays, log = self.run_build([(1, RATE_LIMIT), (6, "Compilation failure")])
        self.assertEqual((code, calls, len(delays)), (6, 2, 1))
        self.assertIn("Compilation failure", log)


if __name__ == "__main__":
    unittest.main()
