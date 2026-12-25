#!/bin/bash
# Codifica el paseo para la web desde los masters (media/clips/h3/master/clip-1.mp4 … clip-6.mp4, 2560×1440, 24 fps).
# Los masters no están en el repo. Uso, desde la raíz:  bash scripts/codificar-clips.sh [tramos…]   (sin números: los 6)
#
# Por cada tramo salen 8 vídeos en src/assets/clips/:
#   wide 2560×1440 · el 16:9 completo, para pantallas horizontales
#   tall  960×1440 · recortado siguiendo el `focus` de src/data/sitio.ts, para teléfonos: toda la resolución del
#                    master en la franja que de verdad se ve
#   cada uno en dos capas (ligero: llega enseguida; pleno: máxima calidad) y dos códecs (AV1 y HEVC).
# Y las imágenes fijas en src/assets/paseo/: el primer fotograma de cada tramo y el último del 6, en las dos formas.
#
# Requisitos del reproductor (src/scripts/clip-player.js): sin audio, un solo track, +faststart, y fotogramas en orden
# de reproducción (HEVC con bframes=0; AV1 siempre cumple). -g = cada cuántos fotogramas se puede empezar a decodificar:
# más alto pesa menos, más bajo responde antes al subir con el scroll.
set -euo pipefail
cd "$(dirname "$0")/.."
M=media/clips/h3/master
CLIPS=src/assets/clips
FOTOS=src/assets/paseo
PRESET_AV1=${PRESET_AV1:-3}
PRESET_HEVC=${PRESET_HEVC:-slow}
mkdir -p "$CLIPS"
FOCUS=($(sed -n '/export const paradas/,/as const/p' src/data/sitio.ts | grep -oE 'focus: [0-9]+' | grep -oE '[0-9]+'))

COLOR=(-pix_fmt yuv420p -color_primaries bt709 -color_trc iec61966-2-1 -colorspace bt709 -color_range tv)

# Recorte vertical 2:3 que sigue el focus: x va de f0 % a f1 % del espacio libre a lo largo de los 192 fotogramas.
# Se recorta a 4× de ancho para que el movimiento sea de un cuarto de píxel y no tiemble.
vertical() { echo "format=yuv444p,scale=10240:1440:flags=bicubic,crop=3840:1440:x='6400*($1+($2-$1)*n/191)/100':y=0,scale=960:1440:flags=lanczos"; }

# variance-boost y aq-mode=3 cuidan los degradados suaves (techos, cielo): sin eso se ven escalones de color que las
# métricas (VMAF) no notan. qp-scale-compress-strength empareja la nitidez entre fotogramas vecinos: al avanzar despacio
# con el scroll, una diferencia ahí se ve como parpadeo.
av1() { # entrada salida filtro crf gop
  ffmpeg -v error -y -i "$1" -an -vf "$3" -c:v libsvtav1 -preset "$PRESET_AV1" -crf "$4" -g "$5" \
    -svtav1-params "lp=4:tune=0:irefresh-type=2:scd=0:enable-variance-boost=1:qp-scale-compress-strength=1" \
    "${COLOR[@]}" -movflags +faststart "$2" 2>/dev/null
}
hevc() {
  ffmpeg -v error -y -i "$1" -an -vf "$3" -c:v libx265 -preset "$PRESET_HEVC" -crf "$4" -tag:v hvc1 \
    -x265-params "log-level=error:pools=4:keyint=$5:min-keyint=$5:scenecut=0:open-gop=0:bframes=0:aq-mode=3" \
    "${COLOR[@]}" -movflags +faststart "$2"
}
fijas() { # master fotograma número focus
  local tmp; tmp=$(mktemp -d)
  local rgb="scale=in_color_matrix=bt709:in_range=tv:out_range=pc,format=rgb24"
  ffmpeg -v error -y -i "$1" -vf "select=eq(n\,$2),$rgb" -frames:v 1 "$tmp/wide.png"
  ffmpeg -v error -y -i "$1" -vf "select=eq(n\,$2),$rgb,crop=960:1440:x=1600*$4/100:y=0" -frames:v 1 "$tmp/tall.png"
  node -e '
    const sharp = require("sharp"); const [dir, out] = process.argv.slice(1);
    (async () => { for (const [f, s] of [["wide", ""], ["tall", "-tall"]]) {
      await sharp(`${dir}/${f}.png`).avif({ quality: 58, effort: 7, chromaSubsampling: "4:2:0" }).toFile(`${out}${s}.avif`);
      await sharp(`${dir}/${f}.png`).webp({ quality: 80, effort: 6 }).toFile(`${out}${s}.webp`);
    } })();' "$tmp" "$FOTOS/paseo-$3"
  rm -r "$tmp"
}

tramo() {
  local k=$1 in=$M/clip-$1.mp4 out=$CLIPS/paseo-$1 t
  t=$(vertical "${FOCUS[$((k-1))]}" "${FOCUS[$k]}")
  av1  "$in" "$out-wide-ligero-av1.mp4"  "scale=960:540:flags=lanczos" 52 48
  hevc "$in" "$out-wide-ligero-hevc.mp4" "scale=960:540:flags=lanczos" 35 48
  av1  "$in" "$out-tall-ligero-av1.mp4"  "$t,scale=480:720:flags=lanczos" 52 48
  hevc "$in" "$out-tall-ligero-hevc.mp4" "$t,scale=480:720:flags=lanczos" 35 48
  av1  "$in" "$out-tall-pleno-av1.mp4"   "$t" 46 16
  hevc "$in" "$out-tall-pleno-hevc.mp4"  "$t" 33 12
  av1  "$in" "$out-wide-pleno-av1.mp4"   null 45 16
  hevc "$in" "$out-wide-pleno-hevc.mp4"  null 33 12
  fijas "$in" 0 "$k" "${FOCUS[$((k-1))]}"
  if [ "$k" = 6 ]; then fijas "$in" 191 7 "${FOCUS[6]}"; fi
  echo "tramo $k listo: $(du -ch "$out"-* | tail -1 | cut -f1)"
}

# De dos en dos, para no ahogar el equipo (con tres a la vez, un Mac mini M4 tarda unos 12 minutos y queda sin aire).
for k in "${@:-1 2 3 4 5 6}"; do for k in $k; do
  while [ "$(jobs -rp | wc -l)" -ge 2 ]; do sleep 1; done
  tramo "$k" &
done; done
wait
