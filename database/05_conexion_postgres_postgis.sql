-- GeoMax: esquema de persistencia compatible con server/postgres-store.mjs
-- Ejecutar dentro de geomax_db, como su propietario, tras habilitar PostGIS
-- con una cuenta administradora. No reemplaza el modelo relacional conceptual.
BEGIN;
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE SCHEMA IF NOT EXISTS geomax_app;
CREATE TABLE IF NOT EXISTS geomax_app.estado (
  id integer PRIMARY KEY CHECK (id = 1),
  datos jsonb NOT NULL CHECK (jsonb_typeof(datos) = 'object'),
  actualizado timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS geomax_app.urbanizaciones_geo (
  id text PRIMARY KEY,
  propiedades jsonb NOT NULL,
  geom geometry(Geometry, 4326) NOT NULL
);
CREATE TABLE IF NOT EXISTS geomax_app.lotes_geo (
  id text PRIMARY KEY,
  propiedades jsonb NOT NULL,
  geom geometry(Geometry, 4326) NOT NULL
);
CREATE TABLE IF NOT EXISTS geomax_app.puntos_geo (
  id text PRIMARY KEY,
  propiedades jsonb NOT NULL,
  geom geometry(Geometry, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS urbanizaciones_geo_geom_gix ON geomax_app.urbanizaciones_geo USING gist (geom);
CREATE INDEX IF NOT EXISTS lotes_geo_geom_gix ON geomax_app.lotes_geo USING gist (geom);
CREATE INDEX IF NOT EXISTS puntos_geo_geom_gix ON geomax_app.puntos_geo USING gist (geom);
COMMIT;
-- No insertar fila en estado: la API importará geomax-local.json al iniciar
-- si no existe el registro id=1. Mantener copia privada del JSON original.
