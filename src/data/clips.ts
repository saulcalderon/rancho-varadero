// Vídeo e imágenes del paseo. Todo sale de los masters con scripts/codificar-clips.sh; aquí solo se arman las URL.
// Pasan por Vite, así que cada archivo lleva un hash en el nombre: el navegador los guarda un año y nunca sirve uno viejo.
import type { ImageMetadata } from 'astro';

const clips = import.meta.glob<string>('../assets/clips/*.mp4', { eager: true, query: '?url', import: 'default' });
const fotos = import.meta.glob<ImageMetadata>('../assets/paseo/*.{avif,webp}', { eager: true, import: 'default' });

function busca<T>(archivos: Record<string, T>, ruta: string): T {
  const archivo = archivos[ruta];
  if (!archivo) throw new Error(`Falta ${ruta}: corre scripts/codificar-clips.sh`);
  return archivo;
}
const clip = (nombre: string) => busca(clips, `../assets/clips/${nombre}.mp4`);
const foto = (nombre: string) => busca(fotos, `../assets/paseo/${nombre}`);

/** Códecs en orden de preferencia, con el perfil y nivel de los archivos: el motor elige el primero que el equipo decodifica bien. */
export const codecs = [
  { name: 'av1', codec: 'av01.0.12M.08' },
  { name: 'hevc', codec: 'hvc1.1.6.L150.90' },
];
export const tamano = [2560, 1440];

/**
 * Tramo k (1 a 6): `wide` es el 16:9 completo; `tall`, el mismo vídeo ya recortado para teléfonos en vertical.
 * Cada lista va de la versión ligera (llega primero) a la de máxima calidad. h264 es el respaldo con <video>.
 */
export const tramo = (k: number) => {
  const capas = (forma: string, codec: string) => [`ligero`, `pleno`].map((capa) => clip(`paseo-${k}-${forma}-${capa}-${codec}`));
  return {
    wide: { av1: capas('wide', 'av1'), hevc: capas('wide', 'hevc'), h264: [`/video/paseo-${k}-m.mp4`, `/video/paseo-${k}.mp4`] },
    tall: { av1: capas('tall', 'av1'), hevc: capas('tall', 'hevc'), h264: [`/video/paseo-${k}-m.mp4`] },
  };
};

/** Imagen fija k (1 a 7): primer fotograma del tramo k; la 7 es el último del tramo 6. */
export const fija = (k: number) => ({
  wide: { avif: foto(`paseo-${k}.avif`), webp: foto(`paseo-${k}.webp`) },
  tall: { avif: foto(`paseo-${k}-tall.avif`), webp: foto(`paseo-${k}-tall.webp`) },
});
