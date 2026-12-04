#!/usr/bin/env python3
"""Generates public/data/ed-catalog.json and public/data/mapping.json.

Edit the tables below, then run:  python3 tools/build-data.py
Every entry is meant to be checked against the Beckhoff product page (link in "quelle").
"""
import json
import pathlib

STAND = "2026-12-03"
OVERVIEW = "https://www.beckhoff.com/de-de/produkte/i-o/ethercat-klemmen/tabellarische-produktuebersicht/"
LIEFERBAR = "lieferbar"
PRUEFEN = "Status prüfen"


def link(t):
    return "https://www.beckhoff.com/" + t.lower()


# ---------------------------------------------------------------- ED/EC catalog
# (type, short description, delivery status as found on beckhoff.com on STAND)
CATALOG = [
    # ED1xxx digital input
    ("ED1004", "4-Kanal-Digital-Eingang 24 V DC, 3 ms, 1-/2-Leiter, Push-in", "angekündigt (ca. Q4/2026)"),
    ("ED1104", "4-Kanal-Digital-Eingang 24 V DC, 3 ms, 2-/3-Leiter, Push-in", "angekündigt (ca. Q1/2027)"),
    ("ED1008", "8-Kanal-Digital-Eingang 24 V DC, 3 ms, Push-in", LIEFERBAR),
    ("ED1808", "8-Kanal-Digital-Eingang 24 V DC, 3 ms, 2-Leiter, Push-in", LIEFERBAR),
    ("ED1809", "16-Kanal-Digital-Eingang 24 V DC, 3 ms, Push-in", PRUEFEN),
    ("ED1819", "16-Kanal-Digital-Eingang 24 V DC, 10 µs, Push-in", PRUEFEN),
    ("ED1829", "16-Kanal-Digital-Eingang 24 V DC, plus-/masseschaltend, Push-in", PRUEFEN),
    ("ED1839", "16-Kanal-Digital-Eingang 24 V DC, Filter einstellbar, Push-in", PRUEFEN),
    ("ED1837", "32-Kanal-Digital-Eingang 24 V DC, Filter einstellbar, Push-in", PRUEFEN),
    ("ED1889", "16-Kanal-Digital-Eingang 24 V DC, masseschaltend, Push-in", PRUEFEN),
    ("ED1897", "32-Kanal-Digital-Eingang 24 V DC, masseschaltend, Filter einstellbar, Push-in", PRUEFEN),
    ("ED1859", "8 Digital-Eingänge + 8 Digital-Ausgänge 24 V DC, 0,5 A, Push-in", PRUEFEN),
    ("ED1504", "4-Kanal-Zähler 24 V DC, 100 kHz, Push-in", PRUEFEN),
    # ED2xxx digital output
    ("ED2004", "4-Kanal-Digital-Ausgang 24 V DC, 0,5 A, Push-in", PRUEFEN),
    ("ED2008", "8-Kanal-Digital-Ausgang 24 V DC, 0,5 A, Push-in", PRUEFEN),
    ("ED2808", "8-Kanal-Digital-Ausgang 24 V DC, 0,5 A, 2-Leiter, Push-in", LIEFERBAR),
    ("ED2809", "16-Kanal-Digital-Ausgang 24 V DC, 0,5 A, Push-in", LIEFERBAR),
    ("ED2889", "16-Kanal-Digital-Ausgang 24 V DC, 0,5 A, masseschaltend, Push-in", PRUEFEN),
    ("ED2807", "32-Kanal-Digital-Ausgang 24 V DC, 0,5 A, Push-in", PRUEFEN),
    ("ED2887", "32-Kanal-Digital-Ausgang 24 V DC, 0,5 A, masseschaltend, Push-in", PRUEFEN),
    ("ED2032", "2-Kanal-Digital-Ausgang 24 V DC, 2 A, Kanaldiagnose, Push-in", PRUEFEN),
    ("ED2034", "4-Kanal-Digital-Ausgang 24 V DC, 2 A, Kanaldiagnose, Push-in", PRUEFEN),
    ("ED2828", "8-Kanal-Digital-Ausgang 24 V DC, 2 A, Push-in", PRUEFEN),
    ("ED2838", "8-Kanal-Digital-Ausgang 24 V DC, 2 A, Kanaldiagnose, Push-in", PRUEFEN),
    ("ED2504", "4-Kanal-PWM-Ausgang 5…24 V DC, 1,5 A, Push-in", PRUEFEN),
    # ED3xxx analog input
    ("ED3072", "2-Kanal-Analog-Eingang ±10 V/±20 mA, single-ended, 16 Bit, 2 ksps, Push-in", PRUEFEN),
    ("ED3172", "2-Kanal-Analog-Eingang ±10 V/±20 mA, 16 Bit, 20 ksps, Push-in", PRUEFEN),
    ("ED3074", "4-Kanal-Analog-Eingang ±10 V/±20 mA, single-ended, 16 Bit, 2 ksps, Push-in", PRUEFEN),
    ("ED3174", "4-Kanal-Analog-Eingang ±10 V/±20 mA, 16 Bit, 20 ksps, Push-in", PRUEFEN),
    ("ED3078", "8-Kanal-Analog-Eingang ±10 V/±20 mA, single-ended, 16 Bit, 2 ksps, Push-in", PRUEFEN),
    ("ED3274", "4-Kanal-Analog-Eingang multifunktional RTD/Thermoelement, Push-in", PRUEFEN),
    ("ED3361", "1-Kanal-DMS-Auswertung, 24 Bit, 5/10 V Sensorversorgung, 1 DI, 1 DO, Push-in", PRUEFEN),
    ("ED3361-0100", "1-Kanal-DMS-Auswertung, 24 Bit, 5/10 V Sensorversorgung, Push-in", PRUEFEN),
    ("ED3362", "2-Kanal-DMS-Auswertung, 24 Bit, 5/10 V Sensorversorgung, 1 DI, 1 DO, Push-in", PRUEFEN),
    ("ED3362-0100", "2-Kanal-DMS-Auswertung, 24 Bit, 5/10 V Sensorversorgung, Push-in", PRUEFEN),
    # ED4xxx analog output
    ("ED4072", "2-Kanal-Analog-Ausgang ±10 V/±20 mA, 16 Bit, 2 ksps, Push-in", PRUEFEN),
    ("ED4074", "4-Kanal-Analog-Ausgang ±10 V/±20 mA, 16 Bit, 2 ksps, Push-in", PRUEFEN),
    ("ED4078", "8-Kanal-Analog-Ausgang ±10 V/±20 mA, 16 Bit, 2 ksps, Push-in", PRUEFEN),
    ("ED4172", "2-Kanal-Analog-Ausgang ±10 V/±20 mA, 16 Bit, 10 ksps, Push-in", PRUEFEN),
    ("ED4174", "4-Kanal-Analog-Ausgang ±10 V/±20 mA, 16 Bit, 10 ksps, Push-in", PRUEFEN),
    # ED5xxx position measurement
    ("ED5002", "2-Kanal-SSI-Geber-Interface, Push-in", PRUEFEN),
    ("ED5112", "2-Kanal-Inkremental-Encoder-Interface 5 V DC, RS422/TTL/Open-Collector, 5 MHz, Push-in", PRUEFEN),
    # ED6xxx communication
    ("ED6060", "Systemklemme für die Beckhoff Diagnostics App", PRUEFEN),
    ("ED6001-0009", "1-Kanal-Schnittstelle RS232, D-Sub", PRUEFEN),
    ("ED6002-0009", "2-Kanal-Schnittstelle RS232, D-Sub", PRUEFEN),
    ("ED6011", "1-Kanal-Schnittstelle RS232/RS422/RS485, Push-in", PRUEFEN),
    ("ED6011-0009", "1-Kanal-Schnittstelle RS232/RS422/RS485, D-Sub", PRUEFEN),
    ("ED6012", "2-Kanal-Schnittstelle RS232/RS422/RS485, Push-in", PRUEFEN),
    ("ED6012-0009", "2-Kanal-Schnittstelle RS232/RS422/RS485, D-Sub", PRUEFEN),
    ("ED6224", "IO-Link-Master, 4 Kanäle, Push-in", PRUEFEN),
    ("ED6781", "M-Bus-Master, Push-in", PRUEFEN),
    # ED7xxx drives
    ("ED7062", "Schrittmotorklemme 48 V DC, 3 A, Push-in", PRUEFEN),
    ("ED7211-0010", "Servomotorklemme 48 V DC, 4,5 A, One Cable Technology (OCT), Push-in", PRUEFEN),
    # ED9xxx system
    ("ED9100", "Potenzialeinspeisung 24 V DC, Push-in", PRUEFEN),
    ("ED9110", "Potenzialeinspeisung 24 V DC mit Diagnose, Push-in", PRUEFEN),
    ("ED9183", "Potenzialverteilung 16 × 1 Potenzial, Push-in", PRUEFEN),
    ("ED9184", "Potenzialverteilung 8 × 24 V DC, 8 × 0 V DC, Push-in (max. 60 V DC/30 V AC)", LIEFERBAR),
    ("ED9186", "Potenzialverteilung 8 × 24 V DC, Push-in", PRUEFEN),
    ("ED9188", "Potenzialverteilung 16 × 24 V DC, Push-in", PRUEFEN),
    ("ED9189", "Potenzialverteilung 16 × 0 V DC, Push-in", PRUEFEN),
    ("ED9410", "E-Bus-Netzteilklemme 2 A mit Diagnose, Push-in", "angekündigt (ca. Q4/2026)"),
    # EC1xxx couplers (push-in generation of the EK couplers, used for ED and EL terminals)
    ("EC1100", "EtherCAT-Koppler, 2 × RJ45 gewinkelt, Push-in, E-Bus max. 2 A, Powerkontakte 24 V DC/10 A", LIEFERBAR),
    ("EC1101", "EtherCAT-Koppler mit ID-Schaltern, 2 × RJ45 gewinkelt, Push-in", "angekündigt (SPS 2026)"),
    ("EC1110", "EtherCAT-Verlängerung (Endklemme), 1 × RJ45 gewinkelt, Push-in", LIEFERBAR),
]

# ---------------------------------------------------------------- EL -> ED
# kind: "direkt" (same function, usually same number), "alternativ" (closest ED type, differences
# in the explanation), "keins" (no ED type; keep the EL type)
NO_RELAY = "Die ED-Serie hat keine Relaisausgänge. EL-Typ beibehalten; EL und ED lassen sich im selben Strang mischen."
ANALOG_IN = ("ED-Analogeingänge sind kombinierte ±10 V/±20 mA-Klemmen mit 16 Bit; den Messbereich "
             "(z. B. 0…10 V oder 4…20 mA) in TwinCAT parametrieren.")
ANALOG_OUT = ("ED-Analogausgänge sind kombinierte ±10 V/±20 mA-Klemmen mit 16 Bit; den Ausgangsbereich "
              "(z. B. 0…10 V oder 4…20 mA) in TwinCAT parametrieren.")
RTD_TC = ("ED3274 ist eine 4-Kanal-Multifunktionsklemme für Widerstandsthermometer und Thermoelemente: "
          "Sensortyp, Anschlussart (2-/3-/4-Leiter) und Kanalanzahl prüfen.")
STEPPER = ("Die ED-Serie hat nur ED7062 (Schrittmotor 48 V DC, 3 A); Encoder-Eingang und Vektorregelung sind "
           "dort nicht angegeben. Kein gleichwertiger Ersatz – EL-Typ beibehalten.")

MAPPING = [
    # digital input
    (["EL1004"], "ED1004", "direkt", "Gleiche Funktion (4 DI, 3 ms), Push-in statt Direktstecktechnik."),
    (["EL1002"], "ED1004", "alternativ", "Die ED-Serie hat keinen 2-Kanal-Eingang; ED1004 hat 4 Kanäle."),
    (["EL1008"], "ED1008", "direkt", "Gleiche Funktion (8 DI, 3 ms, 1-Leiter), Push-in."),
    (["EL1104"], "ED1104", "direkt", "Gleiche Funktion (4 DI, 3 ms, mit Sensorversorgung), Push-in."),
    (["EL1804"], "ED1104", "alternativ",
     "ED1104 kann 2-/3-Leiter, hat aber nicht wie EL1804 je Kanal eigene +24 V/0 V-Klemmstellen → "
     "Sensorversorgung ggf. über ED9184/ED9189 verteilen. Sofort lieferbare Alternative: ED1808 (8 DI, 2-Leiter) "
     "plus ED9189 für 0 V."),
    (["EL1808"], "ED1808", "direkt", "Gleiche Funktion (8 DI, 3 ms, 2-Leiter), Push-in."),
    (["EL1809"], "ED1809", "direkt", "Gleiche Funktion (16 DI, 3 ms), Push-in."),
    (["EL1819"], "ED1819", "direkt", "Gleiche Funktion (16 DI, 10 µs), Push-in."),
    (["EL1859"], "ED1859", "direkt", "Gleiche Funktion (8 DI + 8 DO), Push-in."),
    (["EL1889"], "ED1889", "direkt", "Gleiche Funktion (16 DI, masseschaltend), Push-in."),
    (["EL1012", "EL1014", "EL1018"], "ED1819", "alternativ",
     "Schnelle Eingänge (10 µs) gibt es in der ED-Serie nur 16-kanalig (ED1819)."),
    (["EL1502", "EL1512"], "ED1504", "alternativ",
     "ED1504 ist ein 4-Kanal-Zähler bis 100 kHz – Zählrichtung, Setzen und Ausgänge gegen den EL15xx-Typ prüfen."),
    # digital output
    (["EL2004"], "ED2004", "direkt", "Gleiche Funktion (4 DO, 0,5 A), Push-in."),
    (["EL2002"], "ED2004", "alternativ", "Die ED-Serie hat keinen 2-Kanal-Ausgang mit 0,5 A; ED2004 hat 4 Kanäle."),
    (["EL2008"], "ED2008", "direkt", "Gleiche Funktion (8 DO, 0,5 A), Push-in."),
    (["EL2808"], "ED2808", "direkt", "Gleiche Funktion (8 DO, 0,5 A, 2-Leiter), Push-in."),
    (["EL2809"], "ED2809", "direkt", "Gleiche Funktion (16 DO, 0,5 A), Push-in."),
    (["EL2889"], "ED2889", "direkt", "Gleiche Funktion (16 DO, masseschaltend), Push-in."),
    (["EL2032"], "ED2032", "direkt", "Gleiche Funktion (2 DO, 2 A, Diagnose), Push-in. EL2032 ist laut Beckhoff-Infosys \"last time buy\"."),
    (["EL2034"], "ED2034", "direkt", "Gleiche Funktion (4 DO, 2 A, Diagnose), Push-in. EL2034 ist laut Beckhoff-Infosys \"last time buy\"."),
    (["EL2022"], "ED2032", "alternativ", "2-A-Ausgänge gibt es in der ED-Serie nur mit Kanaldiagnose (ED2032)."),
    (["EL2024"], "ED2034", "alternativ", "2-A-Ausgänge gibt es in der ED-Serie nur mit Kanaldiagnose (ED2034)."),
    (["EL2828"], "ED2828", "direkt", "Gleiche Funktion (8 DO, 2 A), Push-in."),
    (["EL2502"], "ED2504", "alternativ",
     "ED2504 hat 4 PWM-Kanäle (5…24 V DC, 1,5 A) – Frequenzbereich und Betriebsarten gegen EL2502 prüfen."),
    (["EL2602", "EL2612", "EL2622", "EL2622-0010", "EL2624", "EL2634", "EL2652"], None, "keins", NO_RELAY),
    # analog input
    (["EL3001", "EL3011", "EL3021", "EL3041", "EL3051", "EL3061"], "ED3072", "alternativ",
     "Die ED-Serie hat keinen 1-Kanal-Analogeingang; ED3072 hat 2 Kanäle. " + ANALOG_IN),
    (["EL3002", "EL3012", "EL3022", "EL3042", "EL3052", "EL3062"], "ED3072", "alternativ", ANALOG_IN),
    (["EL3004", "EL3014", "EL3024", "EL3044", "EL3054", "EL3064"], "ED3074", "alternativ", ANALOG_IN),
    (["EL3008", "EL3018", "EL3028", "EL3048", "EL3058", "EL3068"], "ED3078", "alternativ", ANALOG_IN),
    (["EL3102", "EL3112", "EL3122", "EL3142", "EL3152", "EL3162"], "ED3172", "alternativ",
     ANALOG_IN + " Für 16-Bit-/Differenzeingänge ED3172 (20 ksps) statt ED3072 (single-ended) prüfen."),
    (["EL3104", "EL3114", "EL3124", "EL3144", "EL3154", "EL3164", "EL3174"], "ED3174", "alternativ",
     ANALOG_IN + " Für 16-Bit-/Differenzeingänge ED3174 (20 ksps) statt ED3074 (single-ended) prüfen."),
    (["EL3201", "EL3202", "EL3204", "EL3214", "EL3311", "EL3312", "EL3314", "EL3318"], "ED3274", "alternativ", RTD_TC),
    (["EL3351", "EL3356", "EL3356-0010"], "ED3361-0100", "alternativ",
     "ED3361-0100: 1-Kanal-DMS, 24 Bit, 5/10 V Sensorversorgung. Variante mit 1 DI/1 DO: ED3361. "
     "Brückenart, Messrate und Filter gegen den EL335x-Typ prüfen."),
    # analog output
    (["EL4001", "EL4011", "EL4021", "EL4031"], "ED4072", "alternativ",
     "Die ED-Serie hat keinen 1-Kanal-Analogausgang; ED4072 hat 2 Kanäle. " + ANALOG_OUT),
    (["EL4002", "EL4012", "EL4022", "EL4032", "EL4102", "EL4112", "EL4122", "EL4132"], "ED4072", "alternativ",
     ANALOG_OUT + " Für schnellere Ausgabe ED4172 (10 ksps)."),
    (["EL4004", "EL4014", "EL4024", "EL4034", "EL4104", "EL4134"], "ED4074", "alternativ",
     ANALOG_OUT + " Für schnellere Ausgabe ED4174 (10 ksps)."),
    (["EL4008", "EL4018", "EL4028", "EL4038"], "ED4078", "alternativ", ANALOG_OUT),
    # position measurement
    (["EL5002"], "ED5002", "direkt", "Gleiche Funktion (2 × SSI), Push-in."),
    (["EL5001"], "ED5002", "alternativ", "Die ED-Serie hat keinen 1-Kanal-SSI-Eingang; ED5002 hat 2 Kanäle."),
    (["EL5101", "EL5102"], "ED5112", "alternativ",
     "ED5112: 2-Kanal-Inkrementalgeber 5 V DC (RS422/TTL/Open-Collector, 5 MHz) – Geberversorgung, Pegel und "
     "Latch-Eingänge gegen den EL510x-Typ prüfen."),
    (["EL5151", "EL5152"], None, "keins",
     "Der einzige ED-Inkrementalgeber (ED5112) arbeitet mit 5-V-RS422/TTL, nicht mit 24-V-HTL. EL-Typ beibehalten."),
    # communication
    (["EL6001"], "ED6001-0009", "direkt", "RS232 mit D-Sub wie EL6001. Push-in-Variante mit RS232/422/485: ED6011."),
    (["EL6002"], "ED6002-0009", "direkt", "2 × RS232 mit D-Sub wie EL6002. Push-in-Variante mit RS232/422/485: ED6012."),
    (["EL6021"], "ED6011", "alternativ", "ED6011 kann RS232/RS422/RS485 (umschaltbar), Push-in. Mit D-Sub: ED6011-0009."),
    (["EL6022"], "ED6012", "alternativ", "ED6012 kann RS232/RS422/RS485 (umschaltbar), Push-in. Mit D-Sub: ED6012-0009."),
    (["EL6224"], "ED6224", "direkt", "Gleiche Funktion (IO-Link-Master, 4 Kanäle), Push-in."),
    (["EL6781"], "ED6781", "direkt", "Gleiche Funktion (M-Bus-Master), Push-in."),
    (["EL6070", "EL6070-0033"], None, "keins", "Die ED-Serie hat keine Lizenzschlüssel-Klemme. EL-Typ beibehalten."),
    # drives
    (["EL7031", "EL7037", "EL7041", "EL7047"], None, "keins", STEPPER),
    (["EL7062"], "ED7062", "direkt", "Gleiche Nummer – Datenblatt vergleichen (48 V DC, 3 A, Push-in)."),
    (["EL7211-0010"], "ED7211-0010", "direkt", "Gleiche Funktion (Servo 48 V DC, 4,5 A, OCT), Push-in."),
    # system
    (["EL9100"], "ED9100", "direkt", "Gleiche Funktion (Potenzialeinspeisung 24 V DC), Push-in."),
    (["EL9110"], "ED9110", "direkt", "Gleiche Funktion (Potenzialeinspeisung mit Diagnose), Push-in."),
    (["EL9184"], "ED9184", "direkt", "Gleiche Funktion (8 × 24 V, 8 × 0 V), Push-in."),
    (["EL9185"], "ED9184", "alternativ",
     "ED9184 hat 8 × 24 V + 8 × 0 V, ist aber nur bis max. 60 V DC/30 V AC zugelassen. EL9185 ist für "
     "Spannungen bis 230 V ausgelegt → Einsatzspannung prüfen."),
    (["EL9186"], "ED9186", "direkt", "Gleiche Funktion (8 × 24 V), Push-in."),
    (["EL9187"], "ED9189", "alternativ", "ED9189 verteilt 0 V mit 16 Klemmstellen – Anzahl prüfen."),
    (["EL9188"], "ED9188", "direkt", "Gleiche Funktion (16 × 24 V), Push-in."),
    (["EL9189"], "ED9189", "direkt", "Gleiche Funktion (16 × 0 V), Push-in."),
    (["EL9410"], "ED9410", "direkt", "Gleiche Funktion (E-Bus-Auffrischung 2 A mit Diagnose), Push-in."),
    (["EL9505", "EL9508", "EL9510", "EL9512", "EL9515"], None, "keins",
     "Die ED-Serie hat keine Netzteilklemme mit eigener Ausgangsspannung. EL-Typ beibehalten."),
    (["EL9011", "EL9012"], None, "keins", "Busendkappe/-klemme bleibt; ED- und EL-Klemmen sind mechanisch kompatibel."),
    # couplers: EK -> EC
    (["EK1100"], "EC1100", "direkt",
     "Koppler der neuen Generation: Push-in statt Federkraft, RJ45 gewinkelt (Kabel direkt in den Kabelkanal, kein großer "
     "Biegeradius). E-Bus max. 2 A und Powerkontakte 24 V DC/10 A wie bisher; mehr E-Bus-Strom über ED9410. "
     "Breite 40 mm – Platz im Aufbau prüfen. Läuft mit ED- und EL-Klemmen."),
    (["EK1100-0008"], "EC1100", "alternativ", "EC1100 hat RJ45-Buchsen (gewinkelt) statt M8 – Netzwerkkabel anpassen."),
    (["EK1101"], "EC1101", "direkt",
     "Koppler mit ID-Schaltern (Hot Connect / Gruppenadressierung), Push-in, RJ45 gewinkelt. "
     "Laut Beckhoff-Pressemitteilung vom 24.11.2026 neu vorgestellt – Lieferstatus prüfen."),
    (["EK1110"], "EC1110", "direkt", "EtherCAT-Verlängerung am Segmentende, Push-in-Generation mit RJ45 gewinkelt."),
    (["EK1122", "EK1122-0008", "EK1121-0010", "EK1521", "EK1521-0010", "EK1561", "EK1501", "EK1501-0010"], None, "keins",
     "Kein Pendant in der EC-Serie gefunden. EK-Typ beibehalten – er funktioniert mit ED- und EL-Klemmen."),
]


def main():
    root = pathlib.Path(__file__).resolve().parent.parent / "public" / "data"
    root.mkdir(parents=True, exist_ok=True)
    cat_types = {t for t, _, _ in CATALOG}
    catalog = {
        "stand": STAND,
        "quelle": OVERVIEW,
        "typen": [{"typ": t, "beschreibung": d, "status": s, "quelle": link(t)} for t, d, s in CATALOG],
    }
    seen = set()
    entries = []
    for els, ed, kind, text in MAPPING:
        assert kind in ("direkt", "alternativ", "keins"), kind
        assert (ed is None) == (kind == "keins"), (els, ed, kind)
        if ed:
            assert ed in cat_types, f"{ed} fehlt im Katalog"
        for el in els:
            assert el not in seen, f"{el} doppelt"
            seen.add(el)
        entries.append({"el": els, "ed": ed, "art": kind, "erklaerung": text,
                        "quelle": link(ed) if ed else OVERVIEW})
    mapping = {"stand": STAND, "quelle": OVERVIEW, "eintraege": entries}
    (root / "ed-catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    (root / "mapping.json").write_text(json.dumps(mapping, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(CATALOG)} ED-/EC-Typen, {len(seen)} bisherige Typen (EL/EK) in {len(entries)} Regeln")


if __name__ == "__main__":
    main()
