import { Metadata } from 'next';
import { pageMetadata, privateNoindexMetadata } from '@/lib/seo/metadata';
import { getFeatureFlagsForSEO } from '@/lib/posthog-feature-flags';
import { SolutionSubPageJsonLd } from '@/components/seo/json-ld';

// Seite nicht indexieren, solange das show-loesungen-dropdown Flag deaktiviert ist
// (analog zu /warteliste/*).
export async function generateMetadata(): Promise<Metadata> {
    const { showLoesungen } = await getFeatureFlagsForSEO();
    return showLoesungen
        ? pageMetadata.loesungenKleineMittlere
        : { ...pageMetadata.loesungenKleineMittlere, ...privateNoindexMetadata };
}

export default function KleineMittlereLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <SolutionSubPageJsonLd
                pageName="Kleine & Mittlere Hausverwaltungen"
                pageUrl={pageMetadata.loesungenKleineMittlere.alternates?.canonical?.toString() ?? ''}
            />
            {children}
        </>
    );
}
