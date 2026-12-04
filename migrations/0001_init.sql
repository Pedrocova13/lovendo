-- Contadores diarios. No se guardan fotos, textos ni IPs: la clave es un hash con sal que cambia cada día.
CREATE TABLE IF NOT EXISTS uso (
  dia TEXT NOT NULL,
  clave TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (dia, clave)
);
CREATE TABLE IF NOT EXISTS cuota (
  dia TEXT PRIMARY KEY,
  neuronas REAL NOT NULL DEFAULT 0
);
