// Copy de la versión dinámica (scroll world). Todos los datos salen de rancho.ts o los confirmó la
// administración (Wi-Fi y mascotas): no agregar precios, reseñas, distancias, premios ni cifras que no estén allí.
// Los `textos` de rancho.ts los usa también la versión "antes", así que no se tocan.
import { contacto, google, mapa, textos, type Lang } from './rancho';

export { google, mapa, type Lang };

export const rutas = { es: '/', en: '/en/' } as const;

const tel = (numero: string) => `tel:${numero.replace(/[^\d+]/g, '')}`;

// WhatsApp con un mensaje inicial en el idioma de la página.
const mensaje = {
  es: 'Hola, quiero cotizar Rancho Varadero. Fechas: ',
  en: 'Hi, I would like a quote for Rancho Varadero. Dates: ',
};
export const whatsapp = (lang: Lang) => `${contacto.whatsapp}?text=${encodeURIComponent(mensaje[lang])}`;

export const telefonos = contacto.telefonos.map((numero) => ({ numero, href: tel(numero) }));

// Las 7 tomas estáticas del paseo, en orden. Sus imágenes y los tramos de vídeo que las unen están en clips.ts.
// `focus` es la posición horizontal (0–100 %) del recorte cuando la pantalla es más estrecha que el 16:9 (móvil),
// elegida mirando cada fotograma para que el sujeto quede a la vista. Los vídeos para teléfono ya vienen recortados
// según estos valores: si cambias uno, vuelve a correr scripts/codificar-clips.sh.
export const paradas = [
  { id: 'inicio', focus: 50 },
  { id: 'descanso', focus: 22 },
  { id: 'sala', focus: 36 },
  { id: 'eventos', focus: 26 },
  { id: 'piscina', focus: 50 },
  { id: 'playa', focus: 55 },
  { id: 'reserva', focus: 68 },
] as const;

// Cuánta pantalla de scroll ocupa cada toma estática (en alturas de pantalla). Más en la primera y la última.
export const ritmo = { parada: 0.9, primera: 1.3, ultima: 1.6, tramo: 1.4, crossfade: 0.07 };

type Parada = {
  lugar: string;
  eyebrow: string;
  titulo: string;
  texto: string;
  pills: string[];
};

const comun = (lang: Lang) => textos[lang];

export const sitio = {
  es: {
    lang: 'es',
    htmlLang: 'es-SV',
    ogLocale: 'es_SV',
    seo: {
      title: 'Rancho de playa en alquiler en El Salvador · Rancho Varadero',
      description:
        'Alquila un rancho de playa en primera fila frente al mar en Playa El Amatal, La Libertad. Hasta 12 personas, 4 habitaciones con aire acondicionado y piscina privada. Cotiza por WhatsApp.',
      ogTitle: 'Rancho Varadero · Tu rancho de playa frente al mar',
      ogDescription:
        'Rancho en alquiler en primera fila en Playa El Amatal. Hasta 12 personas, 4 habitaciones con A/C, piscina privada. Reserva por WhatsApp.',
      ogAlt: 'Piscina azul frente a la casa de Rancho Varadero, entre palmeras',
    },
    saltar: 'Saltar al contenido',
    marca: 'Rancho Varadero',
    volverInicio: 'Rancho Varadero, volver al inicio',
    nav: [
      { href: '#inicio', label: 'Recorrido' },
      { href: '#servicios', label: 'Servicios' },
      { href: '#ubicacion', label: 'Ubicación' },
      { href: '#como-reservar', label: 'Cómo reservar' },
      { href: '#preguntas', label: 'Preguntas' },
    ],
    navLabel: 'Principal',
    menuAbrir: 'Abrir menú',
    menuCerrar: 'Cerrar menú',
    idioma: { label: 'Idioma', actual: 'ES', otro: 'EN', otroNombre: 'English', otroHref: rutas.en, otroLang: 'en' },
    reservarCorto: 'Reservar',
    reservar: comun('es').reservar, // "Reservar por WhatsApp"
    llamar: 'Llamar',
    o: 'o',

    paseo: {
      label: 'Recorrido por Rancho Varadero',
      railLabel: 'Tomas estáticas del recorrido',
      pista: 'Desliza para recorrer el rancho',
      cargando: 'Cargando el recorrido',
      cargandoVideo: 'Cargando video…',
      // Toma estática 0: el hero. Su titular es el único h1 de la página.
      hero: {
        lugar: 'Inicio',
        marca: 'Rancho Varadero · Playa El Amatal',
        titulo: ['Tu rancho de playa', 'en primera fila', 'frente al mar'],
        texto:
          'Piscina privada, 4 habitaciones con aire acondicionado y espacio para hasta 12 personas en La Libertad, El Salvador.',
        prueba: ['Primera fila frente al mar', 'Hasta 12 personas'],
      },
      paradas: [
        {
          lugar: 'Descanso',
          eyebrow: 'Descanso',
          titulo: 'Hamacas a la sombra, junto a la piscina',
          texto: 'Un kiosko con hamacas al lado de la piscina privada, para pasar la tarde a la sombra de las palmeras.',
          pills: ['Kiosko con hamacas', 'Piscina privada'],
        },
        {
          lugar: 'Sala',
          eyebrow: 'Espacio para todos',
          titulo: 'Una sala amplia para la familia y el grupo',
          texto:
            'Paredes de ladrillo, ventiladores de techo y muebles de mimbre. Para dormir, 4 habitaciones con aire acondicionado.',
          pills: ['4 habitaciones con aire acondicionado', 'Hasta 12 personas'],
        },
        {
          lugar: 'Eventos',
          eyebrow: 'Familias y eventos',
          titulo: 'Un corredor techado que se abre al jardín',
          texto:
            'El rancho está equipado para reuniones familiares y eventos, con terraza amplia y cocina totalmente equipada.',
          pills: ['Terraza amplia', 'Cocina totalmente equipada'],
        },
        {
          lugar: 'Piscina',
          eyebrow: 'Piscina privada',
          titulo: 'La piscina, las palmeras y el mar al fondo',
          texto: 'Una piscina privada solo para tu grupo, en primera fila frente al mar.',
          pills: ['Piscina privada', 'Primera fila'],
        },
        {
          lugar: 'Playa',
          eyebrow: 'Directo a la playa',
          titulo: 'Un camino entre palmeras hasta el mar',
          texto: 'El sendero cruza el jardín entre palmeras hasta el kiosko frente al mar, en primera fila.',
          pills: ['Kiosko frente al mar'],
        },
      ] satisfies Parada[],
      final: {
        lugar: 'Reserva',
        eyebrow: 'Reserva tu fecha',
        titulo: 'Rancho Varadero, en Playa El Amatal',
        texto:
          'Hasta 12 personas, parqueo dentro del rancho y primera fila frente al mar. Escríbenos para cotizar tus fechas.',
        pills: ['Hasta 12 personas', 'Parqueo dentro del rancho', 'La Libertad, El Salvador'],
        telefonosLabel: 'WhatsApp y llamadas',
      },
    },

    tagline: {
      label: 'Lo esencial',
      lineas: ['Despiertas en primera fila', 'frente al mar.', 'Piscina privada y lugar', 'para toda la familia.'],
    },

    servicios: {
      eyebrow: 'Servicios',
      titulo: 'Todo lo que necesita tu grupo, dentro del rancho',
      texto: 'Rancho Varadero está totalmente equipado para familias y eventos.',
      items: [
        { icono: 'users', titulo: 'Hasta 12 personas', texto: 'Capacidad para viajar en familia o con amigos.' },
        { icono: 'bed', titulo: '4 habitaciones', texto: 'Todas con aire acondicionado.' },
        { icono: 'pool', titulo: 'Piscina privada', texto: 'Solo para tu grupo, entre palmeras.' },
        { icono: 'cooking', titulo: 'Cocina totalmente equipada', texto: 'Para cocinar en casa durante tu estadía.' },
        { icono: 'sun', titulo: 'Terraza amplia', texto: 'Espacio para reunirse y comer juntos.' },
        { icono: 'car', titulo: 'Parqueo dentro del rancho', texto: 'Tus vehículos se quedan en la propiedad.' },
        { icono: 'wifi', titulo: 'Wi-Fi incluido', texto: 'Internet durante toda tu estadía.' },
        { icono: 'paw', titulo: 'Se aceptan mascotas', texto: 'Tu mascota también puede venir.' },
        { icono: 'waves', titulo: 'Primera fila frente al mar', texto: 'En Playa El Amatal, La Libertad.' },
      ],
    },

    galeria: {
      eyebrow: 'Galería',
      titulo: 'Así es el rancho',
      texto: 'Fotos de la propiedad.',
    },
    alt: comun('es').alt,

    resenas: {
      eyebrow: 'Reseñas',
      titulo: 'Lo que dicen en Google',
      nota: `${google.nota} de 5 en Google, con ${google.total} reseñas (${google.fecha.es}).`,
      estrellas: (n: number) => `${n} de 5 estrellas`,
      fuente: 'Reseña en Google',
      enlace: 'Leer todas las reseñas en Google',
    },

    ubicacion: {
      eyebrow: 'Ubicación',
      titulo: 'En Playa El Amatal, a una hora de San Salvador',
      texto: 'El rancho está en La Libertad, en primera fila frente al mar. En Google Maps aparece como «Rancho Varadero».',
      distancias: [
        { icono: 'airplane', lugar: 'Desde el aeropuerto internacional', tiempo: '35 a 40 min', km: '26 km en carro' },
        { icono: 'car', lugar: 'Desde San Salvador', tiempo: 'Cerca de 1 hora', km: '45 km en carro' },
      ],
      nota: 'Tiempos de Google Maps con tráfico habitual.',
      ruta: 'Cómo llegar',
      ficha: 'Ver en Google Maps',
    },

    pasos: {
      eyebrow: 'Cómo reservar',
      titulo: 'Tu fecha, en tres pasos',
      items: [
        {
          titulo: 'Escríbenos por WhatsApp',
          texto: 'Cuéntanos qué fechas te interesan y cuántas personas vienen, hasta 12.',
        },
        { titulo: 'Recibe tu cotización', texto: 'Te enviamos la cotización por el mismo chat. Si prefieres, llámanos.' },
        { titulo: 'Reserva y llega', texto: 'Confirma tu reserva con nosotros y llega a Playa El Amatal, La Libertad.' },
      ],
    },

    faq: {
      eyebrow: 'Preguntas frecuentes',
      titulo: 'Lo que suelen preguntarnos',
      items: [
        {
          q: '¿Qué es Rancho Varadero?',
          a: 'Es un rancho de playa en alquiler en Playa El Amatal, La Libertad, El Salvador. Está en primera fila frente al mar y tiene 4 habitaciones con aire acondicionado, piscina privada, cocina equipada, Wi-Fi y espacio para hasta 12 personas. Se aceptan mascotas.',
        },
        {
          q: '¿Dónde está Rancho Varadero?',
          a: 'En Playa El Amatal, La Libertad, El Salvador. El rancho está en primera fila frente al mar y aparece en Google Maps como «Rancho Varadero».',
        },
        {
          q: '¿A qué distancia está del aeropuerto y de San Salvador?',
          a: 'Está a 26 km del aeropuerto internacional de El Salvador, entre 35 y 40 minutos en carro. Desde San Salvador son 45 km, cerca de una hora. Son tiempos de Google Maps con tráfico habitual.',
        },
        { q: '¿Cuántas personas caben?', a: 'El rancho tiene capacidad para hasta 12 personas.' },
        { q: '¿Cuántas habitaciones tiene?', a: 'Tiene 4 habitaciones, todas con aire acondicionado.' },
        { q: '¿La piscina es privada?', a: 'Sí. La piscina es privada, solo para tu grupo.' },
        { q: '¿Se puede cocinar en el rancho?', a: 'Sí. El rancho tiene una cocina totalmente equipada.' },
        { q: '¿Hay Wi-Fi?', a: 'Sí, el Wi-Fi está incluido.' },
        { q: '¿Se aceptan mascotas?', a: 'Sí, se aceptan mascotas.' },
        { q: '¿Hay parqueo?', a: 'Sí, hay parqueo dentro del rancho.' },
        {
          q: '¿Se pueden hacer eventos?',
          a: 'El rancho está totalmente equipado para familias y eventos, con terraza amplia. Escríbenos por WhatsApp y cuéntanos qué tienes en mente.',
        },
        {
          q: '¿Cómo cotizo y reservo?',
          a: 'Por WhatsApp al +503 7695-6521 o al +503 7695-6526. También puedes llamarnos a esos mismos números.',
        },
        { q: '¿Quién administra el rancho?', a: 'Rancho Varadero lo administra Alquileres MM (Ranchos MM).' },
      ],
    },

    cta: {
      titulo: ['Tu próxima reunión familiar,', 'frente al mar'],
      texto: 'Escríbenos por WhatsApp con tus fechas y el número de personas. Te respondemos con la cotización.',
    },

    footer: {
      administra: 'Administrado por Alquileres MM (Ranchos MM).',
      ubicacion: comun('es').ubicacion,
      contacto: comun('es').contactoTitulo,
      derechos: comun('es').derechos,
      volverArriba: 'Volver arriba',
    },

    noEncontrada: {
      title: 'Página no encontrada · Rancho Varadero',
      eyebrow: 'Error 404',
      titulo: 'Esta página no existe',
      texto: 'Puede que el enlace esté mal escrito o que la página ya no esté. El rancho sigue en su sitio.',
      volver: 'Volver al inicio',
    },
  },

  en: {
    lang: 'en',
    htmlLang: 'en',
    ogLocale: 'en_US',
    seo: {
      title: 'Beachfront house for rent in El Salvador · Rancho Varadero',
      description:
        'Beachfront rental right on the ocean at Playa El Amatal, La Libertad, El Salvador. Sleeps up to 12, 4 bedrooms with air conditioning and a private pool. Get a quote on WhatsApp.',
      ogTitle: 'Rancho Varadero · Your beachfront house in El Salvador',
      ogDescription:
        'Oceanfront at Playa El Amatal. Sleeps 12, 4 A/C bedrooms, private pool. Reserve on WhatsApp.',
      ogAlt: 'Blue pool in front of the Rancho Varadero house, among palm trees',
    },
    saltar: 'Skip to content',
    marca: 'Rancho Varadero',
    volverInicio: 'Rancho Varadero, back to top',
    nav: [
      { href: '#inicio', label: 'Tour' },
      { href: '#servicios', label: 'Amenities' },
      { href: '#ubicacion', label: 'Location' },
      { href: '#como-reservar', label: 'How to book' },
      { href: '#preguntas', label: 'FAQ' },
    ],
    navLabel: 'Main',
    menuAbrir: 'Open menu',
    menuCerrar: 'Close menu',
    idioma: { label: 'Language', actual: 'EN', otro: 'ES', otroNombre: 'Español', otroHref: rutas.es, otroLang: 'es' },
    reservarCorto: 'Book',
    reservar: comun('en').reservar, // "Book on WhatsApp"
    llamar: 'Call',
    o: 'or',

    paseo: {
      label: 'A walk through Rancho Varadero',
      railLabel: 'Tour stops',
      pista: 'Scroll to walk through the house',
      cargando: 'Loading the tour',
      cargandoVideo: 'Loading video…',
      hero: {
        lugar: 'Home',
        marca: 'Rancho Varadero · Playa El Amatal',
        titulo: ['Your beach house,', 'right on the ocean'],
        texto:
          'A private pool, 4 bedrooms with air conditioning and room for up to 12 guests in La Libertad, El Salvador.',
        prueba: ['First row on the ocean', 'Sleeps up to 12'],
      },
      paradas: [
        {
          lugar: 'Rest',
          eyebrow: 'Rest',
          titulo: 'Hammocks in the shade, right by the pool',
          texto: 'A gazebo with hammocks next to the private pool, for slow afternoons in the shade of the palms.',
          pills: ['Hammock gazebo', 'Private pool'],
        },
        {
          lugar: 'Lounge',
          eyebrow: 'Room for everyone',
          titulo: 'A generous lounge for family and friends',
          texto: 'Brick walls, ceiling fans and wicker sofas. For sleeping, 4 bedrooms with air conditioning.',
          pills: ['4 bedrooms with air conditioning', 'Sleeps up to 12'],
        },
        {
          lugar: 'Events',
          eyebrow: 'Families and events',
          titulo: 'A covered hall that opens onto the garden',
          texto: 'The house is equipped for family gatherings and events, with a large terrace and a fully equipped kitchen.',
          pills: ['Large terrace', 'Fully equipped kitchen'],
        },
        {
          lugar: 'Pool',
          eyebrow: 'Private pool',
          titulo: 'The pool, the palms and the ocean beyond',
          texto: 'A private pool just for your group, in the first row facing the ocean.',
          pills: ['Private pool', 'Beachfront'],
        },
        {
          lugar: 'Beach',
          eyebrow: 'Straight to the beach',
          titulo: 'A path through the palms to the ocean',
          texto: 'The path crosses the lawn between the palms to the beachfront gazebo, in the first row.',
          pills: ['Beachfront gazebo'],
        },
      ] satisfies Parada[],
      final: {
        lugar: 'Book',
        eyebrow: 'Book your dates',
        titulo: 'Rancho Varadero, at Playa El Amatal',
        texto: 'Up to 12 guests, on site parking and the first row facing the ocean. Message us for a quote on your dates.',
        pills: ['Sleeps up to 12', 'On site parking', 'La Libertad, El Salvador'],
        telefonosLabel: 'WhatsApp and calls',
      },
    },

    tagline: {
      label: 'In short',
      lineas: ['Wake up in the first row,', 'facing the ocean.', 'A private pool and room', 'for the whole family.'],
    },

    servicios: {
      eyebrow: 'Amenities',
      titulo: 'Everything your group needs, inside the property',
      texto: 'Rancho Varadero is fully equipped for families and events.',
      items: [
        { icono: 'users', titulo: 'Sleeps up to 12', texto: 'Room for a family trip or a group of friends.' },
        { icono: 'bed', titulo: '4 bedrooms', texto: 'All of them with air conditioning.' },
        { icono: 'pool', titulo: 'Private pool', texto: 'Just for your group, among the palms.' },
        { icono: 'cooking', titulo: 'Fully equipped kitchen', texto: 'Cook at home during your stay.' },
        { icono: 'sun', titulo: 'Large terrace', texto: 'Space to gather and eat together.' },
        { icono: 'car', titulo: 'On site parking', texto: 'Your cars stay inside the property.' },
        { icono: 'wifi', titulo: 'Wi-Fi included', texto: 'Internet throughout your stay.' },
        { icono: 'paw', titulo: 'Pets allowed', texto: 'Your pet is welcome too.' },
        { icono: 'waves', titulo: 'First row on the ocean', texto: 'At Playa El Amatal, La Libertad.' },
      ],
    },

    galeria: {
      eyebrow: 'Gallery',
      titulo: 'A look at the property',
      texto: 'Photos of the house and grounds.',
    },
    alt: comun('en').alt,

    resenas: {
      eyebrow: 'Reviews',
      titulo: 'What guests say on Google',
      nota: `${google.nota} out of 5 on Google, from ${google.total} reviews (${google.fecha.en}).`,
      estrellas: (n: number) => `${n} out of 5 stars`,
      fuente: 'Google review, translated from Spanish',
      enlace: 'Read all the reviews on Google',
    },

    ubicacion: {
      eyebrow: 'Location',
      titulo: 'At Playa El Amatal, an hour from San Salvador',
      texto: 'The house is in La Libertad, in the first row facing the ocean. On Google Maps it is listed as “Rancho Varadero”.',
      distancias: [
        { icono: 'airplane', lugar: 'From the international airport (SAL)', tiempo: '35 to 40 min', km: '26 km (16 mi) by car' },
        { icono: 'car', lugar: 'From San Salvador', tiempo: 'About 1 hour', km: '45 km (28 mi) by car' },
      ],
      nota: 'Google Maps driving times in usual traffic.',
      ruta: 'Get directions',
      ficha: 'View on Google Maps',
    },

    pasos: {
      eyebrow: 'How to book',
      titulo: 'Your dates, in three steps',
      items: [
        { titulo: 'Message us on WhatsApp', texto: 'Tell us which dates you have in mind and how many guests are coming, up to 12.' },
        { titulo: 'Get your quote', texto: 'We send your quote in the same chat. If you prefer, give us a call.' },
        { titulo: 'Book and arrive', texto: 'Confirm your booking with us and head to Playa El Amatal, La Libertad.' },
      ],
    },

    faq: {
      eyebrow: 'FAQ',
      titulo: 'What guests usually ask',
      items: [
        {
          q: 'What is Rancho Varadero?',
          a: 'A beachfront house for rent (a “rancho de playa”) at Playa El Amatal, La Libertad, El Salvador. It faces the ocean in the first row and has 4 bedrooms with air conditioning, a private pool, an equipped kitchen, Wi-Fi and room for up to 12 people. Pets are allowed.',
        },
        {
          q: 'Where is Rancho Varadero?',
          a: 'At Playa El Amatal, La Libertad, El Salvador. The house sits in the first row, facing the ocean, and is listed on Google Maps as “Rancho Varadero”.',
        },
        {
          q: 'How far is it from the airport and from San Salvador?',
          a: 'It is 26 km (16 miles) from El Salvador International Airport (SAL), a 35 to 40 minute drive. From San Salvador it is 45 km (28 miles), about an hour. These are Google Maps times in usual traffic.',
        },
        { q: 'How many guests can stay?', a: 'The house sleeps up to 12 people.' },
        { q: 'How many bedrooms are there?', a: 'There are 4 bedrooms, all with air conditioning.' },
        { q: 'Is the pool private?', a: 'Yes. The pool is private, just for your group.' },
        { q: 'Can we cook at the house?', a: 'Yes. The house has a fully equipped kitchen.' },
        { q: 'Is there Wi-Fi?', a: 'Yes, Wi-Fi is included.' },
        { q: 'Are pets allowed?', a: 'Yes, pets are allowed.' },
        { q: 'Is there parking?', a: 'Yes, there is parking inside the property.' },
        {
          q: 'Can we host an event?',
          a: 'The house is fully equipped for families and events, with a large terrace. Message us on WhatsApp and tell us what you have in mind.',
        },
        {
          q: 'How do I get a quote and book?',
          a: 'On WhatsApp at +503 7695-6521 or +503 7695-6526. You can also call us at the same numbers.',
        },
        { q: 'Who manages the property?', a: 'Rancho Varadero is managed by Alquileres MM (Ranchos MM).' },
      ],
    },

    cta: {
      titulo: ['Your next family getaway,', 'right on the ocean'],
      texto: 'Message us on WhatsApp with your dates and the number of guests. We reply with your quote.',
    },

    footer: {
      administra: 'Managed by Alquileres MM (Ranchos MM).',
      ubicacion: comun('en').ubicacion,
      contacto: comun('en').contactoTitulo,
      derechos: comun('en').derechos,
      volverArriba: 'Back to top',
    },

    noEncontrada: {
      title: 'Page not found · Rancho Varadero',
      eyebrow: 'Error 404',
      titulo: 'This page does not exist',
      texto: 'The link may be mistyped or the page may have moved. The beach house is right where it was.',
      volver: 'Back to home',
    },
  },
} as const;

export type Sitio = (typeof sitio)[Lang];

// Fotos reales de la propiedad (galería, servicios, JSON-LD). Mismo orden que el paseo.
// Son los keyframes retocados del recorrido (media/keyframes/07-final, 16:9, 1440×810). El camino a la playa se
// queda en su foto vertical original: es la pieza alta de la cuadrícula de la galería.
import piscinaCasa from '../assets/galeria/0-piscina-casa.webp';
import kioskoHamacas from '../assets/galeria/1-kiosko-hamacas.webp';
import sala from '../assets/galeria/2-sala.webp';
import corredor from '../assets/galeria/3-corredor.webp';
import piscinaMar from '../assets/galeria/4-piscina-mar.webp';
import caminoPlaya from '../assets/galeria/5-camino-playa.webp';
import aereo from '../assets/galeria/6-aereo.webp';

export const galeria = [
  { src: piscinaCasa, id: 'piscinaCasa', w: 1440, h: 810 },
  { src: kioskoHamacas, id: 'casa', w: 1440, h: 810 },
  { src: sala, id: 'sala', w: 1440, h: 810 },
  { src: corredor, id: 'corredor', w: 1440, h: 810 },
  { src: piscinaMar, id: 'piscinaMar', w: 1440, h: 810 },
  { src: caminoPlaya, id: 'caminoPlaya', w: 1200, h: 1600 },
  { src: aereo, id: 'aereo', w: 1440, h: 810 },
] as const;
