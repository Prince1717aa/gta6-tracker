// leaflet.markercluster cerca Leaflet nella variabile globale "L".
import L from 'leaflet';
(window as unknown as { L: typeof L }).L = L;
export default L;
