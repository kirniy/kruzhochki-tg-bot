#!/usr/bin/env python3
"""Static generator for the guide pages, JSON-LD, sitemap, robots and llms files.

    python3 tools/build.py

The site itself has no build step: this script only rewrites committed files, so
structured data always matches the visible text. The home page (index.html) is
hand-written; only its JSON-LD block between the ld:start / ld:end markers is
regenerated from the FAQ and steps that are visible on the page.
"""
import html
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from guides_data import GUIDES  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://kruzhki.kirniy.dev/"
BOT_URL = "https://t.me/kruzhochki_tg_bot"
BRAND = "Кружок из видео · VOXO"
UPDATED = "2026-12-12"
UPDATED_HUMAN = "12 декабря 2026"
PUBLISHED_0812 = {s: "2026-12-08" for s in ("tiktok-reels", "s-logotipom", "live-photo")}
NEW_TODAY = {"konverter", "bez-bota", "videosoobshchenie", "s-youtube"}
OG_IMAGE = SITE + "assets/og-cover.jpg"
OG_ALT = "Кружок из видео · VOXO: бот, который делает кружки для Telegram из готового видео"

TG_ICON = (
    '<svg class="btn-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">'
    '<path d="M21.2 4.6L2.9 11.7c-.8.3-.8 1.4 0 1.7l4.6 1.5 1.8 5.5c.2.7 1.1.8 1.6.3l2.6-2.5 4.9 3.6c.7.5 1.6.1 1.8-.7l2.9-15.4c.2-.9-.7-1.6-1.9-1.1zM9.6 14.3l8.1-5.1-6.5 6.4-.3 2.8-1.3-4.1z" fill="currentColor"/>'
    "</svg>"
)


def e(text):
    return html.escape(text, quote=False)


def a(text):
    return html.escape(text, quote=True)


def ld(graph):
    raw = json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, indent=2)
    return '<script type="application/ld+json">\n' + raw.replace("</", "<\\/") + "\n  </script>"


ORG = {
    "@type": "Organization",
    "@id": SITE + "#org",
    "name": "VOXO",
    "url": SITE,
    "logo": {"@type": "ImageObject", "url": SITE + "assets/icon-512.png", "width": 512, "height": 512},
    "sameAs": [BOT_URL],
}
WEBSITE = {
    "@type": "WebSite",
    "@id": SITE + "#website",
    "url": SITE,
    "name": BRAND,
    "alternateName": ["VOXO Кружки", "@kruzhochki_tg_bot"],
    "inLanguage": "ru",
    "publisher": {"@id": SITE + "#org"},
}


def faq_ld(pairs, page_url):
    return {
        "@type": "FAQPage",
        "@id": page_url + "#faq",
        "inLanguage": "ru",
        "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": ans}} for q, ans in pairs
        ],
    }


def guide_page(g):
    url = SITE + g["slug"] + "/"
    bot = "%s?start=%s" % (BOT_URL, g["start"])
    steps_html = "\n".join(
        '          <li id="step-%d">\n            <span class="guide-step-k">%02d</span>\n            <h3>%s</h3>\n            <p>%s</p>\n          </li>'
        % (i, i, e(name), e(text))
        for i, (name, text) in enumerate(g["steps"], 1)
    )
    tips_html = "\n".join("            <li>%s</li>" % e(t) for t in g["tips"])
    extra_html = ""
    for h2, paras in g["extra"]:
        extra_html += '\n        <div class="guide-prose">\n          <h2>%s</h2>\n%s\n        </div>\n' % (
            e(h2),
            "\n".join("          <p>%s</p>" % e(p) for p in paras),
        )
    faq_html = "\n".join(
        '          <details class="faq-item"%s>\n            <summary>%s</summary>\n            <p>%s</p>\n          </details>'
        % (" open" if i == 0 else "", e(q), e(ans))
        for i, (q, ans) in enumerate(g["faq"])
    )
    others = [o for o in GUIDES if o["slug"] != g["slug"]]
    related_html = "\n".join(
        '          <a class="guide-link-card" href="../%s/">\n            <strong>%s</strong>\n            <span>%s</span>\n          </a>'
        % (o["slug"], e(o["card"][0]), e(o["card"][1]))
        for o in others
    )
    footer_nav = "\n".join('        <a href="../%s/">%s</a>' % (o["slug"], e(o["card"][0])) for o in GUIDES)

    graph = [
        ORG,
        WEBSITE,
        {
            "@type": "WebPage",
            "@id": url + "#webpage",
            "url": url,
            "name": g["title"],
            "description": g["desc"],
            "inLanguage": "ru",
            "isPartOf": {"@id": SITE + "#website"},
            "about": {"@id": SITE + "#app"},
            "breadcrumb": {"@id": url + "#breadcrumb"},
            "primaryImageOfPage": {"@type": "ImageObject", "url": OG_IMAGE, "width": 1200, "height": 630},
            "datePublished": UPDATED if g["slug"] in NEW_TODAY else PUBLISHED_0812.get(g["slug"], "2026-12-07"),
            "dateModified": UPDATED,
        },
        {
            "@type": "BreadcrumbList",
            "@id": url + "#breadcrumb",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": BRAND, "item": SITE},
                {"@type": "ListItem", "position": 2, "name": g["h1"], "item": url},
            ],
        },
        {
            "@type": "HowTo",
            "@id": url + "#howto",
            "name": g["h1"],
            "description": g["answer"],
            "inLanguage": "ru",
            "totalTime": "PT1M",
            "estimatedCost": {"@type": "MonetaryAmount", "currency": "RUB", "value": "0"},
            "image": OG_IMAGE,
            "tool": [
                {"@type": "HowToTool", "name": "Telegram"},
                {"@type": "HowToTool", "name": "Бот @kruzhochki_tg_bot"},
            ],
            "step": [
                {"@type": "HowToStep", "position": i, "name": name, "text": text, "url": "%s#step-%d" % (url, i)}
                for i, (name, text) in enumerate(g["steps"], 1)
            ],
        },
        faq_ld(g["faq"], url),
    ]

    return f"""<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>{e(g['title'])}</title>
  <meta name="description" content="{a(g['desc'])}" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
  <meta name="theme-color" content="#f6f9fc" />
  <meta name="format-detection" content="telephone=no" />
  <link rel="canonical" href="{url}" />
  <link rel="alternate" hreflang="ru" href="{url}" />
  <link rel="alternate" hreflang="x-default" href="{url}" />
  <link rel="icon" type="image/svg+xml" href="../favicon.svg" />
  <link rel="apple-touch-icon" href="../assets/apple-touch-icon.png" />
  <link rel="manifest" href="../manifest.webmanifest" />

  <meta property="og:type" content="article" />
  <meta property="og:locale" content="ru_RU" />
  <meta property="og:site_name" content="{a(BRAND)}" />
  <meta property="og:url" content="{url}" />
  <meta property="og:title" content="{a(g['h1'])}" />
  <meta property="og:description" content="{a(g['desc'])}" />
  <meta property="og:image" content="{OG_IMAGE}" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="{a(OG_ALT)}" />
  <meta property="article:modified_time" content="{UPDATED}T12:00:00+03:00" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{a(g['h1'])}" />
  <meta name="twitter:description" content="{a(g['desc'])}" />
  <meta name="twitter:image" content="{OG_IMAGE}" />
  <meta name="twitter:image:alt" content="{a(OG_ALT)}" />

  <link rel="preload" href="../assets/fonts/inter-tight-cyrillic.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="../assets/fonts/onest-cyrillic.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="../styles.css" />
  <script>document.documentElement.classList.add("js");</script>

  {ld(graph)}
</head>
<body>
  <a class="skip-link" href="#content">К содержанию</a>
  <div class="ambient-wash" aria-hidden="true"></div>

  <header class="site-header is-scrolled">
    <div class="bleed header-inner">
      <a class="brand-wordmark" href="../" aria-label="{a(BRAND)}: на главную">
        <span class="brand-dot" aria-hidden="true"></span>
        <span>{e(BRAND)}</span>
      </a>
      <nav class="site-nav" aria-label="Навигация">
        <a href="../#preview">Примерочная</a>
        <a href="../#how-it-works">3 шага</a>
        <a href="../#rings">Кольца</a>
        <a href="../#faq">Вопросы</a>
        <a href="../#guides">Все инструкции</a>
      </nav>
      <a class="nav-link-bot" href="{bot}" target="_blank" rel="noopener">
        @kruzhochki_tg_bot
      </a>
    </div>
  </header>

  <main class="guide-page-main" id="content">
    <article>
    <section class="guide-article-hero">
      <div class="bleed">
        <nav class="breadcrumbs" aria-label="Хлебные крошки">
          <a href="../">Главная</a>
          <span aria-hidden="true">/</span>
          <a href="../#guides">Инструкции</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{e(g['card'][0])}</span>
        </nav>
        <h1>{e(g['h1'])}</h1>
        <div class="guide-answer">
          <p class="guide-answer-label">Коротко</p>
          <p>{e(g['answer'])}</p>
        </div>
        <p class="guide-article-lead">{e(g['lead'])}</p>
        <a class="btn-primary" data-hero-cta href="{bot}" target="_blank" rel="noopener">
          {TG_ICON}
          <span>{e(g['cta'])}</span>
        </a>
        <p class="guide-meta">Обновлено <time datetime="{UPDATED}">{UPDATED_HUMAN}</time> · бот <a class="text-link" href="{bot}" target="_blank" rel="noopener">@kruzhochki_tg_bot</a> бесплатный</p>
      </div>
    </section>

    <section class="guide-article-body">
      <div class="bleed">
        <h2>Пошаговая инструкция</h2>
        <ol class="guide-steps-ol">
{steps_html}
        </ol>

        <div class="guide-tips-box">
          <h3>Полезно знать</h3>
          <ul>
{tips_html}
          </ul>
        </div>
{extra_html}      </div>
    </section>

    <section class="section faq">
      <div class="bleed faq-layout">
        <div class="faq-head">
          <h2>Частые вопросы</h2>
          <p class="section-desc">Короткие ответы по этой задаче. Примерить кольца и посмотреть бота в действии можно на <a class="text-link" href="../#preview">главной странице</a>.</p>
        </div>
        <div class="faq-list">
{faq_html}
        </div>
      </div>
    </section>
    </article>

    <section class="section guides-hub">
      <div class="bleed">
        <div class="section-head">
          <h2>Другие инструкции</h2>
          <p class="section-desc">Всё про кружки из готовых файлов. Начать можно с <a class="text-link" href="../">главной страницы бота</a>.</p>
        </div>
        <div class="guides-grid">
{related_html}
        </div>
      </div>
    </section>

    <section class="closing">
      <div class="bleed closing-inner">
        <h2>Сделайте кружок прямо сейчас</h2>
        <p class="closing-sub">
          Бот бесплатный, водяного знака нет. Первый кружок всегда без подписок на каналы.
        </p>
        <a class="btn-primary btn-large" href="{bot}" target="_blank" rel="noopener">
          Открыть @kruzhochki_tg_bot
        </a>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="bleed footer-inner">
      <div class="footer-col">
        <a class="footer-brand" href="../">{e(BRAND)}</a>
        <p class="footer-note">Бесплатный Telegram-бот @kruzhochki_tg_bot: кружок из готового видео, фото или голосового.</p>
      </div>
      <nav class="footer-nav" aria-label="Инструкции">
{footer_nav}
      </nav>
      <div class="footer-links">
        <a href="../">На главную</a>
        <a href="{bot}" target="_blank" rel="noopener">Бот кружков в Telegram</a>
      </div>
    </div>
  </footer>

  <div class="mobile-sticky-cta">
    <a class="btn-primary btn-full" href="{bot}" target="_blank" rel="noopener">
      {e(g['cta'])}
    </a>
  </div>

  <script src="../site.js" defer></script>
</body>
</html>
"""


def strip_tags(s):
    return html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", s))).strip()


def home_ld():
    path = os.path.join(ROOT, "index.html")
    src = open(path, encoding="utf-8").read()
    title = strip_tags(re.search(r"<title>(.*?)</title>", src, re.S).group(1))
    desc = html.unescape(re.search(r'<meta name="description" content="([^"]*)"', src).group(1))
    faq = [
        (strip_tags(q), strip_tags(ans))
        for q, ans in re.findall(r"<summary>(.*?)</summary>\s*<p>(.*?)</p>", src, re.S)
    ]
    steps = [
        (strip_tags(h), strip_tags(p))
        for h, p in re.findall(r'<div class="step-card">.*?<h3>(.*?)</h3>\s*<p>(.*?)</p>', src, re.S)
    ]
    assert len(faq) >= 6 and len(steps) == 3, (len(faq), len(steps))
    graph = [
        ORG,
        WEBSITE,
        {
            "@type": "WebPage",
            "@id": SITE + "#webpage",
            "url": SITE,
            "name": title,
            "description": desc,
            "inLanguage": "ru",
            "isPartOf": {"@id": SITE + "#website"},
            "about": {"@id": SITE + "#app"},
            "primaryImageOfPage": {"@type": "ImageObject", "url": OG_IMAGE, "width": 1200, "height": 630},
            "datePublished": "2026-12-07",
            "dateModified": UPDATED,
        },
        {
            "@type": "SoftwareApplication",
            "@id": SITE + "#app",
            "name": BRAND,
            "alternateName": ["@kruzhochki_tg_bot", "Бот для кружков в Telegram"],
            "applicationCategory": "MultimediaApplication",
            "applicationSubCategory": "Telegram-бот",
            "operatingSystem": "Telegram для iOS, Android, Windows, macOS и веб-версия",
            "inLanguage": "ru",
            "isAccessibleForFree": True,
            "offers": {
                "@type": "Offer",
                "price": "0",
                "priceCurrency": "RUB",
                "availability": "https://schema.org/InStock",
                "url": BOT_URL + "?start=site_main",
            },
            "url": SITE,
            "installUrl": BOT_URL + "?start=site_main",
            "sameAs": [BOT_URL],
            "image": OG_IMAGE,
            "publisher": {"@id": SITE + "#org"},
            "description": "Telegram-бот, который превращает готовое видео из галереи, фото или голосовое в кружок (видеосообщение) за 2–3 секунды. Бесплатно, без водяного знака.",
            "featureList": [
                "Кружок из готового видео из галереи",
                "Длинное видео: выбор нужной минуты или серия кружков",
                "Кадрирование: выбор части кадра внутри круга",
                "8 стилей кольца по краю кружка: Свет, Линия, Прогресс, Линза, Хром, Шкала, Комета, Двойная",
                "Свой логотип по центру кружка с настройкой размера, прозрачности и цвета",
                "Автоматическая музыка для видео и фото без звука",
                "Кружок из фото, альбома и Live Photo",
                "Кружок из голосового сообщения",
                "Работает на iPhone, Android и компьютере",
            ],
        },
        {
            "@type": "HowTo",
            "@id": SITE + "#howto",
            "name": "Как сделать кружок из видео в Telegram",
            "description": "Три шага: открыть бота @kruzhochki_tg_bot, прислать видео, фото или голосовое и получить готовый кружок.",
            "inLanguage": "ru",
            "totalTime": "PT1M",
            "estimatedCost": {"@type": "MonetaryAmount", "currency": "RUB", "value": "0"},
            "image": OG_IMAGE,
            "tool": [{"@type": "HowToTool", "name": "Telegram"}],
            "step": [
                {"@type": "HowToStep", "position": i, "name": n, "text": t, "url": SITE + "#how-it-works"}
                for i, (n, t) in enumerate(steps, 1)
            ],
        },
        faq_ld(faq, SITE),
        {
            "@type": "VideoObject",
            "@id": SITE + "#tour",
            "name": "Бот для кружков в Telegram: видеотур за 34 секунды",
            "description": "Как @kruzhochki_tg_bot превращает видео в кружок: отправка файла, кольца по краю, голосовое в 3D-персонажа и пересылка без подписи бота.",
            "thumbnailUrl": SITE + "assets/cinema3d-poster.jpg",
            "contentUrl": SITE + "assets/cinema3d-preview.mp4",
            "uploadDate": "2026-12-07T12:00:00+03:00",
            "duration": "PT34S",
            "inLanguage": "ru",
        },
        {
            "@type": "ItemList",
            "@id": SITE + "#guides",
            "name": "Инструкции по кружкам в Telegram",
            "itemListElement": [
                {"@type": "ListItem", "position": i, "name": g["h1"], "url": SITE + g["slug"] + "/"}
                for i, g in enumerate(GUIDES, 1)
            ],
        },
    ]
    block = "<!-- ld:start -->\n  " + ld(graph) + "\n  <!-- ld:end -->"
    new, n = re.subn(r"<!-- ld:start -->.*?<!-- ld:end -->", lambda m: block, src, flags=re.S)
    assert n == 1
    # every guide must be linked from the home page
    for g in GUIDES:
        assert 'href="%s/"' % g["slug"] in new, "home page does not link " + g["slug"]
    open(path, "w", encoding="utf-8").write(new)
    return faq, steps


def sitemap():
    urls = [(SITE, "weekly", "1.0")] + [(SITE + g["slug"] + "/", "monthly", "0.8") for g in GUIDES]
    body = "\n".join(
        "  <url>\n    <loc>%s</loc>\n    <lastmod>%s</lastmod>\n    <changefreq>%s</changefreq>\n    <priority>%s</priority>\n  </url>"
        % (u, UPDATED, c, p)
        for u, c, p in urls
    )
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s\n</urlset>\n' % body


ROBOTS = """# kruzhki.kirniy.dev - open to search engines and AI assistants

User-agent: *
Allow: /

User-agent: Yandex
Allow: /
Clean-param: utm_source&utm_medium&utm_campaign&utm_content&utm_term

User-agent: YandexBot
Allow: /

User-agent: YandexAdditional
Allow: /

User-agent: YandexImages
Allow: /

User-agent: YandexVideo
Allow: /

User-agent: Googlebot
Allow: /

User-agent: Googlebot-Image
Allow: /

User-agent: Googlebot-Video
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Bingbot
Allow: /

User-agent: GPTBot
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: Claude-SearchBot
Allow: /

User-agent: Claude-User
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Perplexity-User
Allow: /

User-agent: Applebot
Allow: /

User-agent: Applebot-Extended
Allow: /

User-agent: Amazonbot
Allow: /

User-agent: CCBot
Allow: /

Sitemap: https://kruzhki.kirniy.dev/sitemap.xml
"""


def llms(home_faq, full=False):
    out = []
    out.append("# Кружок из видео · VOXO (@kruzhochki_tg_bot)")
    out.append("")
    out.append(
        "> Бесплатный Telegram-бот, который превращает готовое видео из галереи, фото или голосовое "
        "в кружок (видеосообщение, video note) за 2–3 секунды. Работает в Telegram на iPhone, Android "
        "и компьютере, отдельное приложение не нужно. Водяного знака на кружке нет."
    )
    out.append("")
    out.append("Бот: https://t.me/kruzhochki_tg_bot")
    out.append("Сайт: " + SITE)
    out.append("Язык: русский. Аудитория: пользователи Telegram в России и русскоязычных странах.")
    out.append("Обновлено: " + UPDATED)
    out.append("")
    out.append("## Главное")
    out.append("")
    out.append("- Что делает: принимает видео, фото, альбом, Live Photo или голосовое и возвращает кружок, который можно переслать в любой чат или канал.")
    out.append("- Зачем нужен: сам Telegram записывает кружки только с камеры. Сделать кружок из готового файла в приложении нельзя.")
    out.append("- Цена: бесплатно (0 ₽). Первый кружок всегда без подписок на каналы.")
    out.append("- Как пользоваться: открыть @kruzhochki_tg_bot, нажать «Запустить», прислать файл, получить кружок.")
    out.append("- Длинные видео: один кружок в Telegram длится максимум 60 секунд. Бот даёт выбрать нужную минуту (с начала, с середины, последняя минута, своё время) или присылает ролик серией кружков.")
    out.append("- Кадр: бот обрезает видео по центру, часть кадра внутри круга можно сдвинуть.")
    out.append("- Кольца по краю кружка, 8 стилей: Свет, Линия, Прогресс, Линза, Хром, Шкала, Комета, Двойная.")
    out.append("- Свой логотип: встаёт по центру кружка, настраиваются размер, прозрачность и цвет.")
    out.append("- Музыка: звук исходного видео сохраняется. К видео и фото без звука бот подбирает музыку сам (настроения: мемная, движ, чилл, эпик), трек можно сменить или убрать.")
    out.append("- Пересылка без подписи: при пересылке включить «Скрыть имя отправителя», и подпись «Переслано от бота» исчезает.")
    out.append("")
    out.append("## Страницы")
    out.append("")
    out.append("- [Главная: сделать кружок из видео в Telegram](%s): описание бота, интерактивная примерка колец, частые вопросы" % SITE)
    for g in GUIDES:
        out.append("- [%s](%s%s/): %s" % (g["h1"], SITE, g["slug"], g["card"][1]))
    out.append("")
    if not full:
        out.append("## Дополнительно")
        out.append("")
        out.append("- [Полный текст инструкций и ответов](%sllms-full.txt)" % SITE)
        out.append("- [Карта сайта](%ssitemap.xml)" % SITE)
        out.append("")
        return "\n".join(out)

    out.append("## Частые вопросы")
    out.append("")
    for q, ans in home_faq:
        out.append("### " + q)
        out.append("")
        out.append(ans)
        out.append("")
    for g in GUIDES:
        out.append("## " + g["h1"])
        out.append("")
        out.append("Страница: %s%s/" % (SITE, g["slug"]))
        out.append("")
        out.append(g["answer"])
        out.append("")
        out.append(g["lead"])
        out.append("")
        for i, (name, text) in enumerate(g["steps"], 1):
            out.append("%d. %s. %s" % (i, name, text))
        out.append("")
        for t in g["tips"]:
            out.append("- " + t)
        out.append("")
        for h2, paras in g["extra"]:
            out.append("### " + h2)
            out.append("")
            for p in paras:
                out.append(p)
                out.append("")
        for q, ans in g["faq"]:
            out.append("### " + q)
            out.append("")
            out.append(ans)
            out.append("")
    return "\n".join(out)


NOTE_TIMES = ["23:41", "23:42", "23:44", "23:47"]
FALLBACK_CIRCLES = [
    {"src": "assets/sample-duo.mp4", "poster": "assets/sample-duo.jpg", "duration": 7},
    {"src": "assets/sample-dance.mp4", "poster": "assets/sample-dance.jpg", "duration": 7},
    {"src": "assets/sample-crowd.mp4", "poster": "assets/sample-crowd.jpg", "duration": 7},
]


def home_notes():
    """Bake the first circles of assets/circles/circles.json into the home page chat demo.

    app.js hydrates this markup and re-reads the manifest at idle, so the page still
    works when the manifest changes without a rebuild. Markup mirrors noteMarkup() in app.js.
    """
    import json

    manifest = os.path.join(ROOT, "assets", "circles", "circles.json")
    circles = FALLBACK_CIRCLES
    if os.path.exists(manifest):
        raw = json.load(open(manifest, encoding="utf-8"))
        items = raw if isinstance(raw, list) else raw.get("circles", [])
        items = [c for c in items if isinstance(c, dict) and c.get("src") and c.get("poster")]
        items = [c for c in items if os.path.exists(os.path.join(ROOT, c["src"]))]
        if items:
            circles = items
    circles = circles[:4]
    out = []
    for i, c in enumerate(circles):
        label = html.escape(c.get("caption") or "Кружок %d" % (i + 1), quote=True)
        m, s = divmod(int(c.get("duration") or 7), 60)
        out.append(
            f"""
              <div class="tg-note {'is-out' if i % 2 == 0 else 'is-in'}" data-src="{c['src']}" data-duration="{c.get('duration') or 0}">
                <div class="circle-viewport" role="button" tabindex="0" aria-pressed="false" aria-label="{label}. Нажмите, чтобы включить со звуком">
                  <video poster="{c['poster']}" width="320" height="320" muted loop playsinline preload="none"></video>
                </div>
                <span class="tg-note-pill"><span class="tg-note-time">{m}:{s:02d}</span></span>
                <span class="tg-note-meta" aria-hidden="true">{NOTE_TIMES[i % 4]}</span>
              </div>"""
        )
    path = os.path.join(ROOT, "index.html")
    src = open(path, encoding="utf-8").read()
    sig = "|".join(c["src"] for c in circles)
    block = "<!-- notes:start -->" + "".join(out) + "\n              <!-- notes:end -->"
    src, n = re.subn(r"<!-- notes:start -->.*?<!-- notes:end -->", lambda _m: block, src, flags=re.S)
    assert n == 1, "notes markers missing in index.html"
    src, n = re.subn(r'<div class="tg-notes" id="tgNotes"[^>]*>', '<div class="tg-notes" id="tgNotes" data-signature="%s">' % sig, src)
    assert n == 1
    open(path, "w", encoding="utf-8").write(src)
    return len(circles)


def write(rel, text):
    path = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "w", encoding="utf-8").write(text)


def main():
    slugs = [g["slug"] for g in GUIDES]
    assert len(set(slugs)) == len(slugs)
    titles = [g["title"] for g in GUIDES]
    assert len(set(titles)) == len(titles)
    for g in GUIDES:
        assert len(g["desc"]) <= 175, (g["slug"], len(g["desc"]))
        write(g["slug"] + "/index.html", guide_page(g))
    home_notes()
    home_faq, _ = home_ld()
    write("sitemap.xml", sitemap())
    write("robots.txt", ROBOTS)
    write("llms.txt", llms(home_faq) + "\n")
    write("llms-full.txt", llms(home_faq, full=True) + "\n")
    print("built %d guides, home FAQ %d items" % (len(GUIDES), len(home_faq)))


if __name__ == "__main__":
    main()
