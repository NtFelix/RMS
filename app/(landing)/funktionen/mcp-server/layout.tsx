import { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { FeatureSubPageJsonLd } from '@/components/seo/json-ld';

export const metadata: Metadata = pageMetadata.funktionenMcpServer;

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
