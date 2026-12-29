#!/usr/bin/env python3
"""Do the official pages still say what bruma quotes from them?

Reads docs/quoted-pages.json and looks for each quote, word for word, in the text of its page.
Also fails when a page of ours shows a «quote» that the list does not have.
Needs the network, so it is not part of the gate. One request per second at most.
"""

import argparse
import difflib
import html
import json
import re
import sys
import time
import unicodedata
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAUSE = 1.1
SHORTEST = 25  # «Ventila» and the like are our own words, not quotes


def text_of(markup):
    markup = re.sub(r"(?is)<!--.*?-->|<(script|style)\b.*?</\1\s*>", " ", markup)
    markup = re.sub(r"(?i)</?(p|li|ul|ol|div|br|h[1-6]|tr|td|section|article)\b[^>]*>", " ", markup)
    plain = html.unescape(re.sub(r"<[^>]+>", "", markup))
    return " ".join(unicodedata.normalize("NFC", plain).split())


class Paced(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        time.sleep(PAUSE)
        return super().redirect_request(*args)


def fetch(url):
    time.sleep(PAUSE)
    request = urllib.request.Request(url, headers={"User-Agent": "bruma-quote-check"})
    with urllib.request.build_opener(Paced).open(request, timeout=60) as answer:
        raw = answer.read()
        return raw.decode(answer.headers.get_content_charset() or "utf-8", errors="replace")


def closest(quote, page):
    """The stretch of the page that looks most like the quote."""
    old = quote.split()
    new = page.split()
    match = difflib.SequenceMatcher(None, old, new, autojunk=False)
    block = match.find_longest_match()
    if block.size < 3:
        return None
    start = max(block.b - block.a, 0)
    return " ".join(new[start : start + len(old) + 4])


def unlisted(listed, web):
    files = [*web.glob("*.html"), *web.glob("src/**/*.ts")]
    for path in sorted(files):
        source = path.read_text(encoding="utf-8")
        for shown in re.findall(r"«([^«»]+)»", text_of(source)):
            if len(shown) >= SHORTEST and not any(shown in quote for quote in listed):
                yield path.relative_to(web), shown


def check(entries, web, get=fetch):
    problems = []
    for path, shown in unlisted([e["quote"] for e in entries], web):
        problems.append(f"NOT IN THE LIST, shown in web/{path}:\n  «{shown}»")
    pages = {}
    for entry in entries:
        url, quote = entry["url"], entry["quote"]
        if url not in pages:
            try:
                pages[url] = text_of(get(url))
            except OSError as error:
                pages[url] = None
                problems.append(f"COULD NOT READ (not the same as changed) {url}\n  {error}")
        page = pages[url]
        if page is None or text_of(quote) in page:
            continue
        near = closest(quote, page)
        problems.append(
            f"CHANGED OR GONE {url}\n  we quote: «{quote}»\n  page now: "
            + (f"«{near}»" if near else "nothing like it")
        )
    return problems


def main():
    args = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    args.add_argument("--list", type=Path, default=ROOT / "docs/quoted-pages.json")
    args.add_argument("--web", type=Path, default=ROOT / "web")
    opts = args.parse_args()
    entries = json.loads(opts.list.read_text(encoding="utf-8"))
    problems = check(entries, opts.web)
    for problem in problems:
        print(problem, end="\n\n")
    print(f"{len(entries)} quotes checked, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
