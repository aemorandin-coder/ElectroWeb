// G-80: logos oficiales a color de TikTok e Instagram para el Escenario En Vivo de /sorteo.
// Los colores pertenecen exclusivamente a los logotipos oficiales de cada plataforma (AGENTS.md / PLAN.md §1.0).

export function LogoTikTokColor({ chico = false }: { chico?: boolean }) {
  const caja = chico ? 'h-9 w-9 rounded-lg' : 'h-11 w-11 rounded-xl';
  const icono = chico ? 20 : 24;
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center shadow-sm ${caja}`}
      style={{ backgroundColor: '#000000' }}
    >
      <svg width={icono} height={icono} viewBox="0 0 24 24" className="block">
        <path
          d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.87a8.16 8.16 0 0 0 4.76 1.52v-3.4a4.85 4.85 0 0 1-1-.3z"
          fill="#25F4EE"
          transform="translate(-0.9,-0.8)"
        />
        <path
          d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.87a8.16 8.16 0 0 0 4.76 1.52v-3.4a4.85 4.85 0 0 1-1-.3z"
          fill="#FE2C55"
          transform="translate(0.9,0.8)"
        />
        <path
          d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.87a8.16 8.16 0 0 0 4.76 1.52v-3.4a4.85 4.85 0 0 1-1-.3z"
          fill="#ffffff"
        />
      </svg>
    </span>
  );
}

export function LogoInstagramColor({ chico = false }: { chico?: boolean }) {
  const caja = chico ? 'h-9 w-9 rounded-lg' : 'h-11 w-11 rounded-xl';
  const icono = chico ? 20 : 24;
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center shadow-sm ${caja}`}
      style={{
        background: 'radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285AEB 90%)',
      }}
    >
      <svg width={icono} height={icono} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="block">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1.25" fill="#ffffff" stroke="none" />
      </svg>
    </span>
  );
}
