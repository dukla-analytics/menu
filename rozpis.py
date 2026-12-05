import os
import re
import time
from datetime import datetime
from urllib.parse import urljoin
import requests
import pandas as pd
from bs4 import BeautifulSoup

KATEGORIE_URL = {
    "U17": "https://is.fotbal.cz/public/zapasy/prehled-zapasu.aspx?soutez=08f2d986-58b9-43a7-bb4d-7da464ee0a79",
    "U19": "https://is.fotbal.cz/public/zapasy/prehled-zapasu.aspx?soutez=8b10ab1e-e70a-4dc0-ae6e-6afc42e73b79",  # sem pak vlož URL pro U19
    "U15": "https://is.fotbal.cz/public/zapasy/prehled-zapasu.aspx?soutez=de17578f-6ec4-4623-8d2d-6e4b795a2a8d",  # sem pak vlož URL pro U15
}

# =========================================================
# 2. PŘEVODNÍK NÁZVŮ TÝMŮ: "Název z FAČR": "Název z Wyscoutu"
#    (Chybějící týmy ti skript po spuštění sám vypíše do konzole)
# =========================================================
MAPOVANI_WYSCOUT = {
    "AC Sparta Praha fotbal": "Sparta Praha",
    "FC Baník Ostrava": "Baník Ostrava",
    "FC Hradec Králové": "Hradec Králové",
    "FC Slovácko": "Slovácko",
    "FC ZBROJOVKA BRNO": "Zbrojovka Brno",
    "FC Zlín": "Zlín",
    "FK DUKLA Praha": "Dukla Praha",
    "FK Mladá Boleslav": "Mladá Boleslav",
    "FK PARDUBICE": "Pardubice",
    "FK Teplice - fotbal": "Teplice",
    "MFK Karviná": "Karviná",
    "SK Dynamo Č. Budějovice": "České Budějovice",
    "SK OLOMOUC SIGMA MŽ": "Sigma Olomouc",
    "SK Slavia Praha": "Slavia Praha",
    "Slezský FC Opava": "Opava",
    "VIKTORIA PLZEŇ - fotbal": "Viktoria Plzeň",
    "FK Meteor Praha VIII": "Meteor Praha",
    "SK Slavia Praha - fotbal mládež":"Slavia Praha",
    "FC Hradec Králové - mládež":"Hradec Králové",
    "FC SLOVAN LIBEREC - mládež":"Slovan Liberec",
    "CU Bohemians Praha":"Bohemians 1905",
    "FC Písek":"Písek",
    "FC TEMPO PRAHA":"Tempo Praha",
    "FK VIAGEM Ústí nad Labem - mládež":"Ústí nad Labem",
    "SK Dynamo Č. Budějovice akademie":"České Budějovice",
    "SFK AC SPARTA PRAHA":"Sparta Praha",
    "FK Teplice": "Teplice",
}

# =========================================================
# INTERNÍ NASTAVENÍ
# =========================================================
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "cs-CZ,cs;q=0.9,en;q=0.8",
    "Upgrade-Insecure-Requests": "1",
}


def ocisti_nazev_tymu(nazev: str) -> str:
    """Odstraní pořadí v tabulce na konci názvu, např. 'FC Zlín (9)' -> 'FC Zlín'."""
    nazev = " ".join(nazev.split())
    nazev = re.sub(r"\s*\(\d+\)\s*$", "", nazev)
    return nazev.strip()


def preloz_na_wyscout(facr_nazev: str, nenamapovane: set[str]) -> str:
    """Převede FAČR název přesně podle MAPOVANI_WYSCOUT bez dalších úprav."""
    if facr_nazev in MAPOVANI_WYSCOUT and str(MAPOVANI_WYSCOUT[facr_nazev]).strip():
        return str(MAPOVANI_WYSCOUT[facr_nazev]).strip()
    if facr_nazev:
        nenamapovane.add(facr_nazev)
    return facr_nazev


def parse_dt_radeni(datum_cas: str) -> datetime:
    try:
        return datetime.strptime(datum_cas.strip(), "%d.%m.%Y %H:%M")
    except Exception:
        return datetime.max


def parsuj_detail_souteze(soup: BeautifulSoup, base_url: str, kategorie: str, nenamapovane: set[str]) -> list[dict]:
    """Vytáhne odehraná i kontumovaná utkání ve formátu kompatibilním s dashboard.js a data.js."""
    h = soup.find(["h1", "h2"])
    soutez_nazev = " ".join(h.get_text(" ", strip=True).split()) if h else kategorie
    soutez_nazev = re.split(r"\s+ročník\b", soutez_nazev, maxsplit=1)[0].strip()

    utkani = {}
    aktualni_kolo = ""

    for elem in soup.find_all(["h2", "h3", "h4", "tr"]):
        if elem.name in ("h2", "h3", "h4"):
            m_k = re.search(r"\b(\d+)\.\s*kolo\b", elem.get_text(" ", strip=True), re.I)
            if m_k:
                aktualni_kolo = int(m_k.group(1))
            continue

        tds = elem.find_all("td")
        if len(tds) < 4:
            m_k = re.search(r"^\s*(\d+)\.\s*kolo\b", elem.get_text(" ", strip=True), re.I)
            if m_k:
                aktualni_kolo = int(m_k.group(1))
            continue

        zapis_a = elem.find("a", href=re.compile(r"zapis-o-utkani-report\.aspx", re.I))
        klub_odkazy = elem.find_all("a", href=re.compile(r"informace-o-klubu\.aspx", re.I))

        # U kontumací může chybět odkaz na zápis – řádek pustíme dál, pokud obsahuje oba kluby
        if not zapis_a and len(klub_odkazy) < 2:
            m_k = re.search(r"^\s*(\d+)\.\s*kolo\b", elem.get_text(" ", strip=True), re.I)
            if m_k:
                aktualni_kolo = int(m_k.group(1))
            continue

        texty = [" ".join(td.get_text(" ", strip=True).split()) for td in tds]
        stav = " ".join(zapis_a.get_text(" ", strip=True).split()) if zapis_a else ""

        cislo_utkani = ""
        datum_cas = ""
        vysledek = ""
        je_kontumace = False
        kolo = aktualni_kolo
        stadion = ""

        pouzite_indexy = set()
        for idx, txt in enumerate(texty):
            if not cislo_utkani and re.match(r"^20\d{2}[0-9A-Za-z]{6}\d{4}$", txt):
                cislo_utkani = txt
                pouzite_indexy.add(idx)
                continue

            m_dt = re.search(r"(\d{1,2}\.\d{1,2}\.\d{4}(?:\s+\d{1,2}:\d{2})?)", txt)
            if m_dt:
                if not datum_cas:
                    datum_cas = m_dt.group(1)
                pouzite_indexy.add(idx)
                continue

            if tds[idx].find("a", href=re.compile(r"zapis-o-utkani-report\.aspx", re.I)):
                pouzite_indexy.add(idx)
                continue

            if not vysledek and not re.search(r"\d{1,2}\.\d{1,2}\.\d{4}", txt):
                if not tds[idx].find("a", href=re.compile(r"informace-o-klubu\.aspx", re.I)):
                    # Zvládne běžné skóre i všechny varianty kontumací:
                    # "0 : 3 (K)", "0 : 3 (1:0) (K)", "(K) 0 : 3", "0 : 3 kont."
                    m_v = re.match(r"^(?:\([Kk]\)\s*)?(\d{1,2})\s*:\s*(\d{1,2})(?:\b|\s|\(|$)", txt)
                    if m_v and not re.match(r"^\d{1,2}:0\d$", txt):
                        je_kontumace = bool(re.search(r"(?:\(\s*k\s*\)|\bkont|\bk\b)", txt, re.I))
                        vysledek = f"{m_v.group(1)} : {m_v.group(2)}" + (" (K)" if je_kontumace else "")
                        pouzite_indexy.add(idx)
                        continue

        # Přeskočí všechna neodehraná / nevyplněná utkání
        if not vysledek:
            continue

        if cislo_utkani and not kolo:
            kolo_str = cislo_utkani[-4:-2]
            if kolo_str.isdigit():
                kolo = int(kolo_str)

        domaci_raw, hoste_raw = "", ""
        if len(klub_odkazy) >= 2:
            domaci_raw = ocisti_nazev_tymu(klub_odkazy[0].get_text(" ", strip=True))
            hoste_raw = ocisti_nazev_tymu(klub_odkazy[1].get_text(" ", strip=True))
            for idx, txt in enumerate(texty):
                if idx not in pouzite_indexy and txt and not txt.isdigit():
                    if not tds[idx].find("a", href=re.compile(r"informace-o-klubu\.aspx", re.I)):
                        stadion = txt
                        break
        else:
            zbyvajici = [
                texty[i] for i in range(len(texty))
                if i not in pouzite_indexy and texty[i] and not texty[i].isdigit()
            ]
            if len(zbyvajici) >= 2:
                domaci_raw = ocisti_nazev_tymu(zbyvajici[0])
                hoste_raw = ocisti_nazev_tymu(zbyvajici[1])
                if len(zbyvajici) >= 3:
                    stadion = zbyvajici[2]
            elif len(zbyvajici) == 1 and " - " in zbyvajici[0]:
                d_cast, h_cast = zbyvajici[0].split(" - ", 1)
                domaci_raw = ocisti_nazev_tymu(d_cast)
                hoste_raw = ocisti_nazev_tymu(h_cast)

        if zapis_a:
            plna_url = urljoin(base_url, zapis_a.get("href", ""))
            m_zid = re.search(r"zapas=([0-9a-fA-F-]+)", plna_url)
            zapas_id = m_zid.group(1) if m_zid else plna_url
        else:
            zapas_id = cislo_utkani or f"{kolo}|{datum_cas}|{domaci_raw}|{hoste_raw}"
            if not stav and je_kontumace:
                stav = "kontumace"

        if zapas_id in utkani:
            continue

        domaci = preloz_na_wyscout(domaci_raw, nenamapovane)
        hoste = preloz_na_wyscout(hoste_raw, nenamapovane)

        utkani[zapas_id] = {
            "Round": kolo,
            "Date": datum_cas,
            "Home": domaci,
            "Away": hoste,
            "Score": vysledek,
            "Place": stadion,
            "Status": stav,
            "League": soutez_nazev,
        }

    vysledek_list = list(utkani.values())
    vysledek_list.sort(
        key=lambda x: (x["Round"] if isinstance(x["Round"], int) else 999, parse_dt_radeni(x["Date"]))
    )
    return vysledek_list

def stahni_url_s_opakovanim(session: requests.Session, url: str, pokusy: int = 3, timeout=(15, 60)) -> requests.Response:
    """Stáhne URL s delším timeoutem a automatickým opakováním při výpadku serveru."""
    posledni_chyba = None
    for pokus in range(1, pokusy + 1):
        try:
            resp = session.get(url, timeout=timeout)
            resp.raise_for_status()
            return resp
        except requests.RequestException as e:
            posledni_chyba = e
            if pokus < pokusy:
                cekani = pokus * 4
                print(f"    Pokus {pokus}/{pokusy} selhal ({e.__class__.__name__}), čekám {cekani} s...")
                time.sleep(cekani)
    raise posledni_chyba


def stahni_kategorii(session: requests.Session, kategorie: str, url: str, nenamapovane: set[str]):
    m_soutez = re.search(r"(?:soutez|req)=([0-9a-fA-F-]+)", url)
    if not m_soutez:
        print(f"[{kategorie}] Chyba: z URL se nepodařilo vyčíst GUID kód soutěže.")
        return

    detail_url = f"https://is.fotbal.cz/public/souteze/detail-souteze.aspx?req={m_soutez.group(1)}"
    resp = stahni_url_s_opakovanim(session, detail_url)
    if "detail-souteze.aspx" not in resp.url.lower():
        time.sleep(1.5)
        resp = stahni_url_s_opakovanim(session, detail_url)

    soup = BeautifulSoup(resp.text, "html.parser")
    utkani = parsuj_detail_souteze(soup, resp.url, kategorie, nenamapovane)

    if not utkani:
        print(f"[{kategorie}] Nenalezena žádná odehraná utkání.")
        return

    vystup_cesta = os.path.join(BASE_DIR, f"rozpis_{kategorie}.csv")
    df = pd.DataFrame(utkani)
    df.to_csv(vystup_cesta, index=False, encoding="utf-8-sig")

    print(f"[{kategorie}] Hotovo: {len(utkani)} odehraných utkání -> rozpis_{kategorie}.csv")


def main():
    aktivni = {k: v for k, v in KATEGORIE_URL.items() if v.strip().startswith("http")}
    if not aktivni:
        print("V KATEGORIE_URL není vyplněná žádná platná adresa.")
        return

    session = requests.Session()
    session.headers.update(HEADERS)

    # Inicializace session cookies na hlavní stránce
    stahni_url_s_opakovanim(session, "https://is.fotbal.cz/public/?sport=fotbal")
    time.sleep(1.5)

    nenamapovane = set()

    for idx, (kategorie, url) in enumerate(aktivni.items()):
        try:
            stahni_kategorii(session, kategorie, url, nenamapovane)
        except Exception as e:
            print(f"[{kategorie}] Chyba při stahování po všech pokusech: {e}")
        if idx < len(aktivni) - 1:
            time.sleep(3.0)

    if nenamapovane:
        print("\n--- Týmy bez překladu (zkopíruj do MAPOVANI_WYSCOUT) ---")
        for nazev in sorted(nenamapovane):
            print(f'    "{nazev}": "{nazev}",')


if __name__ == "__main__":
    main()