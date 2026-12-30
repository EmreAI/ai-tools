"""Renew a Moodle mobile token through an existing Chrome sign-in."""

import argparse
import asyncio
import hashlib
import json
import os
import secrets
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

import httpx

from get_token import decode_launch_url, launch_url, normalise


class BrowserLoginError(Exception):
    pass


def data_dir(url: str) -> Path:
    root = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share")
    return root / "moodle-mcp" / hashlib.sha256(url.encode()).hexdigest()[:24]


def _read_credentials(url: str) -> dict:
    try:
        data = json.loads((data_dir(url) / "token.json").read_text())
        if isinstance(data.get("token"), str) and isinstance(data.get("userid"), int):
            return data
    except (OSError, ValueError, AttributeError):
        pass
    return {}


def get_token(url: str) -> str | None:
    return _read_credentials(url).get("token")


def _save_credentials(folder: Path, token: str, userid: int) -> None:
    with tempfile.NamedTemporaryFile(mode="w", dir=folder, delete=False) as fp:
        path = Path(fp.name)
        try:
            json.dump({"token": token, "userid": userid}, fp)
            fp.flush()
            os.replace(path, folder / "token.json")
        finally:
            path.unlink(missing_ok=True)


def _origin(url: str) -> tuple:
    parts = urlsplit(url)
    return parts.scheme, parts.hostname, parts.port or 443


async def _browser_token(url: str, profile: Path, interactive: bool) -> str:
    from playwright.async_api import Error, async_playwright

    passport = secrets.token_hex(8)
    launch = launch_url(url, passport)
    timeout = 480 if interactive else 15
    try:
        async with async_playwright() as browser:
            context = await browser.chromium.launch_persistent_context(
                str(profile),
                channel="chrome",
                headless=not interactive,
                args=["--restore-last-session"],
                timeout=10_000,
            )
            try:
                page = context.pages[0]
                await page.goto(launch, wait_until="domcontentloaded", timeout=15_000)
                deadline = asyncio.get_running_loop().time() + timeout
                retried_dashboard = False
                while asyncio.get_running_loop().time() < deadline:
                    if _origin(page.url) == _origin(url):
                        links = await page.locator('a[href^="moodlemobile://token="]').evaluate_all(
                            "(links) => links.map(link => link.getAttribute('href'))"
                        )
                        for link in links:
                            token, signed = decode_launch_url(link, url, passport)
                            if signed and token:
                                return token
                        path = urlsplit(page.url).path.rstrip("/")
                        if not retried_dashboard and path in ("", "/my", "/my/index.php"):
                            retried_dashboard = True
                            await page.goto(launch, wait_until="domcontentloaded", timeout=15_000)
                    await asyncio.sleep(0.5)
            finally:
                await context.close()
    except Error:
        raise BrowserLoginError("Chrome could not complete the Moodle login.") from None
    raise BrowserLoginError("Moodle requires a sign-in in Chrome.")


async def renew(url: str, rejected_token: str | None = None, *, interactive: bool = False) -> str:
    folder = data_dir(url)
    profile = folder / "chrome"
    if not interactive and not (profile / "Default").is_dir():
        raise BrowserLoginError("Set up the Moodle Chrome profile first.")

    try:
        from filelock import AsyncFileLock, Timeout
        import playwright.async_api
    except ImportError:
        raise BrowserLoginError("Install the optional Chrome login dependencies first.") from None

    folder.mkdir(parents=True, mode=0o700, exist_ok=True)
    try:
        async with AsyncFileLock(folder / "chrome.lock", timeout=40):
            cached = _read_credentials(url)
            if not interactive and cached.get("token") and cached["token"] != rejected_token:
                return cached["token"]
            token = await _browser_token(url, profile, interactive)
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.post(
                    f"{url}/webservice/rest/server.php",
                    data={"wstoken": token, "wsfunction": "core_webservice_get_site_info", "moodlewsrestformat": "json"},
                )
                response.raise_for_status()
                info = response.json()
            userid = info.get("userid") if isinstance(info, dict) else None
            if not isinstance(userid, int) or "exception" in info:
                raise BrowserLoginError("Moodle rejected the new token.")
            if cached.get("userid", userid) != userid:
                raise BrowserLoginError("Chrome signed into a different Moodle account.")
            _save_credentials(folder, token, userid)
            return token
    except (Timeout, httpx.HTTPError, OSError, ValueError):
        raise BrowserLoginError("Could not save a verified token from Moodle. Try the Chrome login again.") from None


def main() -> None:
    parser = argparse.ArgumentParser(description="Set up Chrome sign-in for the Moodle MCP.")
    parser.add_argument("url", help="Base HTTPS URL of your Moodle site")
    args = parser.parse_args()
    url = normalise(args.url)
    print("Sign in to Moodle in the Chrome window. It will close once Moodle accepts the token.", flush=True)
    try:
        asyncio.run(renew(url, interactive=True))
    except BrowserLoginError as exc:
        parser.exit(1, f"{exc}\n")
    print("Moodle login saved.")


if __name__ == "__main__":
    main()
