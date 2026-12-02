#!/usr/bin/env python3
"""Turn the raw NGSL-project lists into static JSON for the app and the puzzle generator."""
import bz2
import csv
import io
import json
import os
import re
import sys
from collections import defaultdict

try:
    from zhconv import convert as _zh_convert

    def to_simplified(text):
        return _zh_convert(text, "zh-cn")
except ImportError:  # examples stay in whatever script the contributor used
    def to_simplified(text):
        return text

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
SOURCES = os.environ.get("WG_SOURCES", "/tmp/wg")
OUT_STATIC = os.path.join(ROOT, "static", "data")
OUT_BUILD = os.path.join(ROOT, "data", "build")

LISTS = [
    # id, name, zh name, stats file, rank column, teaching file, band size, source page
    ("ngsl", "NGSL", "通用核心词", "NGSL_12_stats.csv", "SFI Rank",
     "NGSL_12_lemmatized_for_teaching.csv", 500, "new-general-service-list",
     "The 2,809 words that cover about 92% of general English."),
    ("ngsl_s", "NGSL-Spoken", "口语核心词", "NGSL-Spoken_12_stats.csv", "Rank",
     "NGSL-Spoken_12_lemmatized_for_teaching.csv", 250, "ngsl-spoken",
     "721 words that cover about 90% of unscripted spoken English."),
    ("nawl", "NAWL", "学术词", "NAWL_12_stats.csv", "Rank",
     "NAWL_12_lemmatized_for_teaching.csv", 250, "new-academic-word-list",
     "957 academic words that sit on top of the NGSL."),
    ("tsl", "TSL", "托业词", "TSL_12_stats.csv", "TSL Rank",
     "TSL_12_lemmatized_for_teaching.csv", 250, "toeic-service-list",
     "1,250 words that sit on top of the NGSL for the TOEIC test."),
    ("bsl", "BSL", "商务词", "BSL_120_stats.csv", "BSL Rank",
     "BSL_120_lemmatized_for_teaching.csv", 500, "business-service-list",
     "1,744 business words that sit on top of the NGSL."),
]


def read_text(path):
    data = open(path, "rb").read()
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    raise RuntimeError("cannot decode " + path)


def read_stats(path, rank_col):
    rows = csv.DictReader(io.StringIO(read_text(path)))
    key = rows.fieldnames[0]
    out = []
    for row in rows:
        lemma = (row.get(key) or "").strip()
        # Spreadsheet exports turned true/false into upper-case booleans.
        if lemma != "I":
            lemma = lemma.lower()
        rank = (row.get(rank_col) or "").strip()
        if not lemma or not rank.isdigit():
            continue
        out.append((lemma, int(rank)))
    out.sort(key=lambda item: item[1])
    return out


def read_forms(path):
    forms = defaultdict(list)
    for line in read_text(path).splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = [p.strip().lower() for p in line.split(",") if p.strip()]
        head = parts[0]
        for form in parts[1:]:
            if form != head and form not in forms[head]:
                forms[head].append(form)
        forms.setdefault(head, forms[head])
    return forms


SENSE_SPLIT = re.compile(r"[,;，；]\s*")
POS_PREFIX = re.compile(r"^([a-z]+\.(?:\s*&\s*[a-z]+\.)*)\s*(.*)$")


def short_gloss(translation):
    lines = []
    for line in translation.replace("\\r", "").split("\\n"):
        line = line.strip()
        if not line or line.startswith("["):
            continue
        match = POS_PREFIX.match(line)
        pos, body = (match.group(1), match.group(2)) if match else ("", line)
        senses = [s.strip() for s in SENSE_SPLIT.split(body) if s.strip()]
        senses = [s for s in senses if not s.startswith("[")][:3]
        if not senses:
            continue
        lines.append((pos + " " if pos else "") + "；".join(senses))
        if len(lines) == 3:
            break
    return "\n".join(lines)


def load_ecdict(wanted):
    found = {}
    path = os.path.join(SOURCES, "ecdict.csv")
    if not os.path.exists(path):
        print("! ecdict.csv missing: glosses will be empty", file=sys.stderr)
        return found
    csv.field_size_limit(10 ** 8)
    with open(path, encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            word = row["word"]
            key = word.lower()
            if key not in wanted:
                continue
            # Prefer the entry spelled exactly like the lemma over a capitalised variant.
            if key in found and word != key:
                continue
            gloss = short_gloss(row["translation"] or "")
            if not gloss:
                continue
            found[key] = {"zh": gloss, "ipa": (row["phonetic"] or "").strip()}
    return found


# ECDICT has no usable entry for these, or leads with a sense no learner needs first.
GLOSS_OVERRIDES = {
    "a": "art. 一（个）；每一",
    "online": "adj. 在线的；联网的\nadv. 在线地",
}

TOKEN = re.compile(r"[A-Za-z]+(?:'[A-Za-z]+)?")


def load_examples(form_to_lemma, easy_words):
    """Pick one short Tatoeba English sentence with a Mandarin translation per lemma."""
    paths = [os.path.join(SOURCES, name) for name in
             ("cmn-eng_links.tsv.bz2", "cmn_sentences.tsv.bz2", "eng_sentences.tsv.bz2")]
    if not all(os.path.exists(p) for p in paths):
        print("! Tatoeba exports missing: examples will be empty", file=sys.stderr)
        return {}
    eng_to_cmn = {}
    with bz2.open(paths[0], "rt", encoding="utf-8") as handle:
        for line in handle:
            cmn_id, eng_id = line.split()
            eng_to_cmn.setdefault(int(eng_id), int(cmn_id))
    cmn = {}
    with bz2.open(paths[1], "rt", encoding="utf-8") as handle:
        for line in handle:
            sid, _, text = line.rstrip("\n").split("\t", 2)
            cmn[int(sid)] = text
    best = {}
    with bz2.open(paths[2], "rt", encoding="utf-8") as handle:
        for line in handle:
            sid, _, text = line.rstrip("\n").split("\t", 2)
            zh = cmn.get(eng_to_cmn.get(int(sid), -1))
            if not zh or len(text) > 70 or len(zh) > 40 or '"' in text:
                continue
            tokens = list(TOKEN.finditer(text))
            if not 4 <= len(tokens) <= 11:
                continue
            lowered = [t.group(0).lower() for t in tokens]
            ease = sum(1 for t in lowered if t in easy_words) / len(lowered)
            score = ease * 10 - abs(len(tokens) - 7) * 0.4
            for token, low in zip(tokens, lowered):
                lemma = form_to_lemma.get(low)
                if lemma is None:
                    continue
                current = best.get(lemma)
                # A sentence that uses the headword itself beats one that uses an inflected form.
                local = score + (1.5 if low == lemma else 0)
                if current is None or local > current[0]:
                    best[lemma] = (local, text, zh, token.start(), len(low))
    return {lemma: [text, to_simplified(zh), start, length]
            for lemma, (_, text, zh, start, length) in best.items()}


def main():
    os.makedirs(OUT_STATIC, exist_ok=True)
    os.makedirs(OUT_BUILD, exist_ok=True)

    lists = {}
    forms = defaultdict(list)
    for list_id, name, zh_name, stats, rank_col, teaching, band_size, page, blurb in LISTS:
        entries = read_stats(os.path.join(RAW, stats), rank_col)
        seen, ranked = set(), []
        for lemma, _ in entries:
            if lemma.lower() in seen:
                continue
            seen.add(lemma.lower())
            ranked.append(lemma)
        lists[list_id] = ranked
        for head, variants in read_forms(os.path.join(RAW, teaching)).items():
            for form in variants:
                if form not in forms[head]:
                    forms[head].append(form)

    all_lemmas = {lemma.lower() for ranked in lists.values() for lemma in ranked}
    form_to_lemma = {}
    for lemma in all_lemmas:
        form_to_lemma[lemma] = lemma
    for head, variants in forms.items():
        if head not in all_lemmas:
            continue
        for form in variants:
            form_to_lemma.setdefault(form, head)

    easy_words = set()
    for lemma in lists["ngsl"][:1500]:
        easy_words.add(lemma.lower())
        easy_words.update(forms.get(lemma.lower(), []))

    ecdict = load_ecdict(all_lemmas)
    examples = load_examples(form_to_lemma, easy_words)

    meta, dictionary = [], {}
    for list_id, name, zh_name, _, _, _, band_size, page, blurb in LISTS:
        words = []
        for index, lemma in enumerate(lists[list_id]):
            key = lemma.lower()
            rank = index + 1
            band = index // band_size + 1
            info = dict(ecdict.get(key, {}))
            if key in GLOSS_OVERRIDES:
                info["zh"] = GLOSS_OVERRIDES[key]
            entry = {"w": lemma, "r": rank, "b": band, "zh": info.get("zh", ""),
                     "ipa": info.get("ipa", ""), "f": forms.get(key, [])}
            if key in examples:
                entry["ex"] = examples[key]
            words.append(entry)
            slot = dictionary.setdefault(key, {"w": key, "f": forms.get(key, []), "lists": {}})
            slot["lists"][list_id] = rank
        with open(os.path.join(OUT_STATIC, "words-%s.json" % list_id), "w", encoding="utf-8") as out:
            json.dump(words, out, ensure_ascii=False, separators=(",", ":"))
        total = len(words)
        meta.append({
            "id": list_id, "name": name, "zh": zh_name, "blurb": blurb, "count": total,
            "bandSize": band_size, "bands": (total - 1) // band_size + 1,
            "source": "https://www.newgeneralservicelist.com/" + page,
        })
        with_gloss = sum(1 for w in words if w["zh"])
        with_example = sum(1 for w in words if "ex" in w)
        print("%-7s %5d words  gloss %5.1f%%  example %5.1f%%" % (
            list_id, total, 100 * with_gloss / total, 100 * with_example / total))

    with open(os.path.join(OUT_STATIC, "lists.json"), "w", encoding="utf-8") as out:
        json.dump(meta, out, ensure_ascii=False, indent=1)
    with open(os.path.join(OUT_BUILD, "dictionary.json"), "w", encoding="utf-8") as out:
        json.dump(sorted(dictionary.values(), key=lambda d: d["w"]), out, separators=(",", ":"))
    print("unique words across lists: %d" % len(dictionary))


if __name__ == "__main__":
    main()
