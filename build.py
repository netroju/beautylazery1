#!/usr/bin/env python3
"""Собирает index.html из src/template.html и данных в data/*.json.

Запуск: python3 build.py
"""
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).parent
NBSP = "\u00a0"
MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля",
          "августа", "сентября", "октября", "ноября", "декабря"]


def load(name):
    return json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))


def esc(text):
    return html.escape(text, quote=True)


def money(value):
    return f"{value:,}".replace(",", NBSP) + NBSP + "₽"


def price_text(item):
    if item.get("priceTo"):
        return f"{item['price']:,}".replace(",", NBSP) + "–" + money(item["priceTo"])
    if item.get("from"):
        return "от" + NBSP + money(item["price"])
    return money(item["price"])


def plural(number, one, few, many):
    tail = number % 100
    if 11 <= tail <= 14:
        return many
    tail = number % 10
    if tail == 1:
        return one
    if 2 <= tail <= 4:
        return few
    return many


def group_count(group):
    return sum(len(section["items"]) for section in group["sections"])


def section_min(group, title_part):
    for section in group["sections"]:
        if title_part in section["title"]:
            return min(item["price"] for item in section["items"])
    raise KeyError(title_part)


def norm(text):
    return text.lower().replace("ё", "е")


def build_services(groups):
    by_id = {group["id"]: group for group in groups}
    laser, skin, inject = by_id["laser"], by_id["skin"], by_id["inject"]
    aesthetic, depil, more = by_id["aesthetic"], by_id["depil"], by_id["more"]
    rows = [
        (laser, "Александритовый лазер Candela GentleLase Pro-U и диодный аппарат. Отдельные зоны, комплексы и всё тело.",
         [f"зоны от {money(section_min(laser, 'Диодный'))}", f"комплексы от {money(section_min(laser, 'Александритовый'))}"]),
        (skin, "Лазерное омоложение лица, шеи и декольте, удаление пигментации на александритовом лазере.",
         [f"пигментация от {money(section_min(skin, 'пигментации'))}", f"омоложение от {money(section_min(skin, 'омоложение'))}"]),
        (inject, "Биоревитализация, мезотерапия, ботулинотерапия, контурная пластика губ и скул, липолитики, плазмолифтинг.",
         [f"мезотерапия от {money(section_min(inject, 'Мезотерапия'))}", f"биоревитализация от {money(section_min(inject, 'Биоревитализация'))}"]),
        (aesthetic, "Консультация косметолога, комбинированные чистки, пилинги и комплексы для лица.",
         [f"пилинги от {money(section_min(aesthetic, 'Пилинги'))}", f"чистки от {money(section_min(aesthetic, 'Чистки'))}"]),
        (depil, "Сахарная депиляция по зонам — от верхней губы до ног полностью — и электроэпиляция.",
         [f"шугаринг от {money(section_min(depil, 'Шугаринг'))}"]),
        (more, "Прокол мочек ушей с серёжками в подарок, пирсинг, скульптурирующий массаж RSL.",
         [f"пирсинг {money(section_min(more, 'Пирсинг'))}", f"массаж {money(section_min(more, 'Массаж'))}"]),
    ]
    out = []
    for number, (group, text, prices) in enumerate(rows, 1):
        count = group_count(group)
        word = plural(count, "услуга", "услуги", "услуг")
        price_html = "".join(f"<span>{esc(line)}</span>" for line in prices)
        out.append(
            f'    <li class="index__row">\n'
            f'      <a class="index__link" href="#prices" data-goto="{group["id"]}">\n'
            f'        <span class="index__no">{number:02d}</span>\n'
            f'        <span class="index__main"><span class="index__title">{esc(group["title"])}</span>'
            f'<span class="index__text">{esc(text)}</span></span>\n'
            f'        <span class="index__price">{price_html}</span>\n'
            f'        <span class="index__go"><span class="label">{count}{NBSP}{word}</span>'
            f'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>\n'
            f'      </a>\n'
            f'    </li>'
        )
    return "\n".join(out)


def build_tabs(groups):
    out = []
    for position, group in enumerate(groups):
        selected = "true" if position == 0 else "false"
        tabindex = "0" if position == 0 else "-1"
        out.append(
            f'        <button class="tab" type="button" role="tab" id="tab-{group["id"]}" '
            f'aria-controls="panel-{group["id"]}" aria-selected="{selected}" tabindex="{tabindex}" '
            f'data-group="{group["id"]}"><span class="tab__no">{position + 1:02d}</span>'
            f'<span class="tab__name">{esc(group["title"])}</span>'
            f'<span class="tab__n">{group_count(group)}</span></button>'
        )
    return "\n".join(out)


def build_panels(groups):
    out = []
    for position, group in enumerate(groups):
        active = " is-active" if position == 0 else ""
        out.append(
            f'      <section class="panel{active}" role="tabpanel" id="panel-{group["id"]}" '
            f'aria-labelledby="tab-{group["id"]}" data-group="{group["id"]}" tabindex="-1">'
        )
        out.append(
            f'        <header class="panel__head"><h3 class="panel__title">{esc(group["title"])}</h3>'
            f'<p class="panel__lead">{esc(group["lead"])}</p></header>'
        )
        for section in group["sections"]:
            out.append('        <div class="plist">')
            out.append(f'          <h4 class="plist__title label">{esc(section["title"])}</h4>')
            out.append('          <ul class="rows">')
            for item in section["items"]:
                name = item["name"]
                context = section["title"].split(" — ")[0]
                full = name if norm(name) == norm(section["title"]) else f"{context}: {name}"
                search = norm(" ".join([name, section["title"], group["title"]]))
                note = f'<span class="row__note">{esc(item["note"])}</span>' if item.get("note") else ""
                approx = "1" if item.get("from") or item.get("priceTo") else "0"
                out.append(
                    f'            <li class="row" data-full="{esc(full)}" data-price="{item["price"]}" '
                    f'data-approx="{approx}" data-ptext="{esc(price_text(item))}" data-search="{esc(search)}">'
                    f'<span class="row__name">{esc(name)}{note}</span>'
                    f'<span class="row__dots" aria-hidden="true"></span>'
                    f'<span class="row__price">{esc(price_text(item))}</span>'
                    f'<button class="row__add" type="button" aria-pressed="false" '
                    f'aria-label="Добавить в запись: {esc(full)}">'
                    f'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">'
                    f'<path class="i-plus" d="M12 5v14M5 12h14"/><path class="i-check" d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
                    f'</button></li>'
                )
            out.append('          </ul>')
            out.append('        </div>')
        out.append('      </section>')
    return "\n".join(out)


def build_gallery(items, visible=12):
    out = []
    for position, item in enumerate(items):
        extra = ' data-extra' if position >= visible else ''
        caption = "Салон" if item["cat"] == "salon" else "Процедуры и результаты"
        out.append(
            f'    <li class="gal__item" data-cat="{item["cat"]}"{extra}>'
            f'<a href="assets/img/gallery/{item["id"]}.jpg" data-lb data-cap="{caption}" '
            f'data-w="{item["w"]}" data-h="{item["h"]}">'
            f'<img src="assets/img/thumbs/{item["id"]}.jpg" width="{item["tw"]}" height="{item["th"]}" '
            f'loading="lazy" decoding="async" alt="{esc(item["alt"])}"></a></li>'
        )
    return "\n".join(out)


def build_aspects(aspects):
    out = []
    for aspect in aspects:
        share = round(aspect["positive"] / aspect["total"] * 100)
        out.append(
            f'          <li class="aspect"><span class="aspect__name">{esc(aspect["name"])}</span>'
            f'<span class="aspect__bar" aria-hidden="true"><i style="width:{share}%"></i></span>'
            f'<span class="aspect__val">{share}%</span>'
            f'<span class="aspect__cnt">{aspect["positive"]} из {aspect["total"]}</span></li>'
        )
    return "\n".join(out)


def human_date(iso):
    year, month, day = (int(part) for part in iso.split("-"))
    return f"{day}{NBSP}{MONTHS[month - 1]} {year}"


def build_reviews(reviews):
    out = []
    for number, review in enumerate(reviews, 1):
        paragraphs = "".join(f"<p>{esc(paragraph)}</p>" for paragraph in review["text"])
        initial = esc(review["name"].strip()[0].upper())
        out.append(
            f'      <li class="rev"><article>'
            f'<p class="rev__mark" aria-hidden="true">“</p>'
            f'<div class="rev__text" id="rev-{number}">{paragraphs}</div>'
            f'<button class="link rev__more" type="button" aria-expanded="false" aria-controls="rev-{number}" hidden>Читать полностью</button>'
            f'<footer class="rev__foot"><span class="rev__ava" aria-hidden="true">{initial}</span>'
            f'<span class="rev__who"><b>{esc(review["name"])}</b>'
            f'<time datetime="{review["date"]}">{human_date(review["date"])}</time></span>'
            f'<span class="rev__rate" role="img" aria-label="Оценка {review["rating"]} из 5">★★★★★</span>'
            f'</footer></article></li>'
        )
    return "\n".join(out)


def build_jsonld(salon):
    data = {
        "@context": "https://schema.org",
        "@type": "BeautySalon",
        "name": salon["name"],
        "image": "assets/img/og.jpg",
        "telephone": salon["phones"],
        "address": {
            "@type": "PostalAddress",
            "addressCountry": "RU",
            "addressRegion": "Московская область",
            "addressLocality": "Щёлково",
            "streetAddress": "микрорайон Финский, 2",
        },
        "geo": {"@type": "GeoCoordinates", "latitude": salon["geo"][0], "longitude": salon["geo"][1]},
        "openingHours": "Mo-Su 09:00-22:00",
        "priceRange": "₽₽",
        "aggregateRating": {
            "@type": "AggregateRating",
            "ratingValue": salon["rating"]["value"],
            "ratingCount": salon["rating"]["ratings"],
            "reviewCount": salon["rating"]["reviews"],
        },
        "sameAs": [salon["maps"], salon["vk"]],
    }
    return json.dumps(data, ensure_ascii=False)


SHORT = (r"(?<![\w\u00a0-])((?:[ВвИиКкСсУуОоАа]|[Нн]а|[Пп]о|[Зз]а|[Ии]з|[Оо]т|[Дд]о|[Дд]ля|[Нн]о|[Нн]е|"
         r"[Вв]о|[Сс]о|[Оо]б|[Пп]ри|[Бб]ез|[Ии]ли|[Чч]то|[Кк]ак))\s+(?=\S)")


def typograph(page):
    parts = re.split(r"(<[^>]+>)", page)
    raw = False
    for position, part in enumerate(parts):
        if part.startswith("<"):
            tag = part.lower()
            if tag.startswith(("<script", "<style")):
                raw = True
            elif tag.startswith(("</script", "</style")):
                raw = False
            continue
        if raw or not part.strip():
            continue
        text = re.sub(SHORT, lambda match: match.group(1) + NBSP, part)
        text = re.sub(r"[ \t]+—[ \t]+", NBSP + "— ", text)
        parts[position] = text
    return "".join(parts)


def main():
    groups = load("prices.json")
    reviews = load("reviews.json")
    gallery = load("gallery.json")
    salon = load("salon.json")
    total = sum(group_count(group) for group in groups)
    laser = next(group for group in groups if group["id"] == "laser")
    alex = next(section for section in laser["sections"] if "Александритовый" in section["title"])

    page = (ROOT / "src" / "template.html").read_text(encoding="utf-8")
    replacements = {
        "{{JSONLD}}": build_jsonld(salon),
        "{{SERVICES}}": build_services(groups),
        "{{TABS}}": build_tabs(groups),
        "{{PANELS}}": build_panels(groups),
        "{{GALLERY}}": build_gallery(gallery),
        "{{ASPECTS}}": build_aspects(salon["aspects"]),
        "{{REVIEWS}}": build_reviews(reviews),
        "{{COUNT}}": str(total),
        "{{GCOUNT}}": str(len(gallery)),
        "{{GSALON}}": str(sum(1 for item in gallery if item["cat"] == "salon")),
        "{{GWORK}}": str(sum(1 for item in gallery if item["cat"] == "work")),
        "{{ALEX_MIN}}": money(min(item["price"] for item in alex["items"])),
        "{{ALEX_ALL}}": money(max(item["price"] for item in alex["items"])),
    }
    for key, value in replacements.items():
        page = page.replace(key, value)
    leftover = re.findall(r"\{\{[A-Z_]+\}\}", page)
    if leftover:
        raise SystemExit(f"Незаполненные поля шаблона: {leftover}")
    page = typograph(page)
    (ROOT / "index.html").write_text(page, encoding="utf-8")
    print(f"index.html собран: {total} услуг, {len(gallery)} фото, {len(reviews)} отзывов")


if __name__ == "__main__":
    main()
