/**
 * Persistencia PostgreSQL/PostGIS para GeoMax (modo opcional).
 * Mantiene el contrato de la API existente y centraliza los datos en PostgreSQL.
 * La tabla estado es fuente de verdad JSONB; las 3 tablas *_geo exponen
 * copias geográficas consultables con funciones PostGIS.
 * NO modifica las tablas antiguas del esquema public.
 */
import fs from 'node:fs'

export async function connectPostgres({ initialize = false } = {}) {
  let Pool
  try { ({ Pool } = await import('pg')) }
  catch { throw new Error('Falta el controlador pg. En GeoMax ejecuta: npm install pg') }

  let connectionString = (process.env.GEOMAX_DATABASE_URL || process.env.DATABASE_URL)?.trim()
  const sslMode = process.env.GEOMAX_DB_SSL || "disable"
  if (!["disable","require"].includes(sslMode)) throw new Error("GEOMAX_DB_SSL debe ser disable o require.")
  // Evita que parámetros de la URL anulen la verificación TLS explícita de pg.
  if (connectionString && process.env.GEOMAX_DB_SSL) {
    const url = new URL(connectionString)
    for (const key of ["sslmode","sslcert","sslkey","sslrootcert","ssl"]) url.searchParams.delete(key)
    connectionString = url.toString()
  }
  const config = connectionString ? { connectionString } : {
    host: process.env.PGHOST || '127.0.0.1',
    port: Number(process.env.PGPORT || 5432),
    database: process.env.PGDATABASE || 'geomax_db',
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || undefined
  }
  if (sslMode === 'require') {
    config.ssl = { rejectUnauthorized: true }
    if (process.env.GEOMAX_DB_CA_PATH) config.ssl.ca = fs.readFileSync(process.env.GEOMAX_DB_CA_PATH,'utf8')
  }
  if (process.env.GEOMAX_DB_SSL === 'disable') config.ssl = false
  const pool = new Pool({ ...config, max: 4, connectionTimeoutMillis: 6000,
    idleTimeoutMillis: 20000, application_name: 'geomax-api' })
  try {
    await pool.query('SELECT 1')
    if (initialize) {
      const sql = fs.readFileSync(new URL('../database/05_conexion_postgres_postgis.sql',import.meta.url),'utf8')
      await pool.query(sql)
    }
    const check = await pool.query("SELECT to_regclass('geomax_app.estado') AS table_name")
    if (!check.rows[0]?.table_name) {
      throw new Error('No existe geomax_app.estado. Ejecuta el SQL database/05_conexion_postgres_postgis.sql en geomax_db.')
    }
    await pool.query(`CREATE TABLE IF NOT EXISTS geomax_app.respaldos_masivos (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, fecha timestamptz NOT NULL DEFAULT now(), datos jsonb NOT NULL)` )
  } catch (err) {
    await pool.end()
    throw new Error('No fue posible preparar PostgreSQL: ' + err.message)
  }
  return {
    async load() {
      const result = await pool.query('SELECT datos FROM geomax_app.estado WHERE id=1')
      return result.rows[0]?.datos ?? null
    },
    async save(data, { onlyIfEmpty = false } = {}) {
      const client=await pool.connect()
      try {
        await client.query('BEGIN')
        if (onlyIfEmpty) {
          await client.query('LOCK TABLE geomax_app.estado IN EXCLUSIVE MODE')
          const existing = await client.query('SELECT 1 FROM geomax_app.estado WHERE id=1')
          if (existing.rowCount) throw new Error('La base de destino ya tiene datos; no se sobrescribió nada.')
        }
        await client.query(`INSERT INTO geomax_app.estado (id,datos,actualizado)
          VALUES (1,$1::jsonb,NOW())
          ON CONFLICT(id) DO UPDATE SET datos=EXCLUDED.datos, actualizado=NOW()`,
          [JSON.stringify(data)])
        // Copias cartográficas PostGIS, sincronizadas con el mismo COMMIT.
        const collections=data.collections||{}
        for (const [key,table] of [
          ['lotes','lotes_geo'], ['puntos','puntos_geo'], ['urbanizaciones','urbanizaciones_geo']
        ]) {
          // No se usan estas tablas como origen de la información; son proyecciones de la fuente JSONB.
          await client.query(`DELETE FROM geomax_app.${table}`)
          for (const feature of collections[key]?.features||[]) {
            const {id,...properties}=feature.properties||{}
            if (!id || !feature.geometry) continue
            await client.query(`INSERT INTO geomax_app.${table} (id,propiedades,geom)
              VALUES ($1,$2::jsonb,ST_SetSRID(ST_GeomFromGeoJSON($3),4326))`,
              [String(id),JSON.stringify(properties),JSON.stringify(feature.geometry)])
          }
        }
        await client.query('COMMIT')
      } catch (err) {
        await client.query('ROLLBACK').catch(()=>{})
        throw err
      } finally {client.release()}
    },
    async backup(data) {
      await pool.query('INSERT INTO geomax_app.respaldos_masivos(datos) VALUES ($1::jsonb)', [JSON.stringify(data)])
    },
    async health() {
      const r=await pool.query('SELECT NOW() AS fecha')
      return {connected:true,serverTime:r.rows[0]?.fecha}
    },
    async close() {await pool.end()}
  }
}
