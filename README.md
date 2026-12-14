# PB-Pool

Handy-App fürs Team: Fuhrpark (HU-Status), Breakoutboxen und Werkzeuge verleihen.

- Läuft als Web-App über GitHub Pages, Daten liegen in Supabase.
- Zugang: Jede Person bekommt in Supabase unter *Authentication → Users* einen eigenen Login. Registrieren ist abgeschaltet.
- Auf dem Handy: Seite öffnen und „Zum Home-Bildschirm“ hinzufügen.

## Dateien
- `index.html` – Oberfläche
- `store.js` – Verbindung zu Supabase
- `config.js` – Project URL und Publishable key (öffentlich, geschützt durch Login und Row Level Security)
- `supabase-setup.sql` – Tabellen, Zugriffsschutz und Startdaten
