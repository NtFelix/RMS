import { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { privateNoindexMetadata } from '@/lib/seo/metadata';
import { getFeatureFlagsForSEO } from '@/lib/posthog-feature-flags';
import { FeatureSubPageJsonLd } from '@/components/seo/json-ld';

// Nicht indexieren, solange das Flag aus ist (wie /loesungen/*)
export async function generateMetadata(): Promise<Metadata> {
    const { showApi } = await getFeatureFlagsForSEO();
    return showApi ? pageMetadata.funktionenApi : { ...pageMetadata.funktionenApi, ...privateNoindexMetadata };
}

export default function ApiLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <FeatureSubPageJsonLd
                pageName="API"
                pageUrl={pageMetadata.funktionenApi.alternates?.canonical?.toString() ?? ''}
            />
            {children}
        </>
    );
}
