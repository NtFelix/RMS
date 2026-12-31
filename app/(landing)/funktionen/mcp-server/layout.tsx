import { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { privateNoindexMetadata } from '@/lib/seo/metadata';
import { getFeatureFlagsForSEO } from '@/lib/posthog-feature-flags';
import { FeatureSubPageJsonLd } from '@/components/seo/json-ld';

// Nicht indexieren, solange das Flag aus ist (wie /loesungen/*)
export async function generateMetadata(): Promise<Metadata> {
    const { showMcpServer } = await getFeatureFlagsForSEO();
    return showMcpServer ? pageMetadata.funktionenMcpServer : { ...pageMetadata.funktionenMcpServer, ...privateNoindexMetadata };
}

export default function McpLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <FeatureSubPageJsonLd
                pageName="MCP-Server"
                pageUrl={pageMetadata.funktionenMcpServer.alternates?.canonical?.toString() ?? ''}
            />
            {children}
        </>
    );
}
