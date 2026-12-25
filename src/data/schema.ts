// JSON-LD de la portada: LodgingBusiness + WebSite + FAQPage. Solo datos verificados (rancho.ts / sitio.ts):
// sin precios (no los publicamos) y sin aggregateRating ni review: Google no admite que un negocio marque en su
// propio sitio las reseñas que tiene en otro. Las reseñas se muestran en la página, con enlace a Google.
import { contacto, mapa } from './rancho';
import { galeria, rutas, sitio, type Lang } from './sitio';

export function structuredData(lang: Lang, site: URL | undefined) {
  const t = sitio[lang];
  const abs = (path: string) => (site ? new URL(path, site).href : undefined);
  const home = abs(rutas[lang]);
  const id = (frag: string) => (site ? `${abs(rutas.es)}#${frag}` : undefined);
  const amenidades = sitio[lang].servicios.items.map((item) => ({
    '@type': 'LocationFeatureSpecification',
    name: item.titulo,
    value: true,
  }));

  const negocio = {
    '@type': 'LodgingBusiness',
    '@id': id('rancho'),
    name: 'Rancho Varadero',
    description: t.seo.description,
    url: home,
    telephone: contacto.telefonos[0],
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Playa El Amatal',
      addressRegion: 'La Libertad',
      addressCountry: 'SV',
    },
    geo: { '@type': 'GeoCoordinates', latitude: mapa.lat, longitude: mapa.lng },
    hasMap: mapa.ficha,
    petsAllowed: true,
    maximumAttendeeCapacity: 12,
    containsPlace: {
      '@type': 'House',
      name: 'Rancho Varadero',
      numberOfBedrooms: 4,
      occupancy: { '@type': 'QuantitativeValue', maxValue: 12 },
    },
    amenityFeature: amenidades,
    image: site ? galeria.map((foto) => abs(typeof foto.src === 'string' ? foto.src : foto.src.src)) : undefined,
    brand: { '@type': 'Organization', name: 'Alquileres MM', alternateName: 'Ranchos MM' },
    contactPoint: contacto.telefonos.map((telephone) => ({
      '@type': 'ContactPoint',
      telephone,
      contactType: 'reservations',
      availableLanguage: ['es', 'en'],
    })),
  };

  const faq = {
    '@type': 'FAQPage',
    '@id': home ? `${home}#preguntas` : undefined,
    inLanguage: t.htmlLang,
    mainEntity: t.faq.items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };

  const web = {
    '@type': 'WebSite',
    '@id': id('web'),
    url: abs(rutas.es),
    name: 'Rancho Varadero',
    inLanguage: ['es-SV', 'en'],
  };

  return { '@context': 'https://schema.org', '@graph': [negocio, web, faq] };
}
