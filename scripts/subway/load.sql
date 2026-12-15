-- data/*.csv 를 운영 DB에 한 번 넣는다 (V55 적용 후). data 디렉터리에서: psql "$DATABASE_URL" -f ../load.sql
BEGIN;
\copy subway_stations (id, name, lat, lng, bjd_code, road_address) FROM 'subway_stations.csv' WITH (FORMAT csv, HEADER true)
\copy subway_lines (id, code, name, headway_seconds) FROM 'subway_lines.csv' WITH (FORMAT csv, HEADER true)
\copy subway_station_nodes (id, station_id, line_id, station_code) FROM 'subway_station_nodes.csv' WITH (FORMAT csv, HEADER true)
\copy subway_edges (id, from_node_id, to_node_id, kind, duration_seconds, distance_m, is_fallback) FROM 'subway_edges.csv' WITH (FORMAT csv, HEADER true)
COMMIT;
