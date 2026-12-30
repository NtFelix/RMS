import McpGeschichte from '@/app/modern/components/mcp-geschichte';
import { SeiteMitFlag } from '@/app/modern/components/seite-mit-flag';
import { POSTHOG_FEATURE_FLAGS } from '@/lib/constants';

export default function McpPage() {
    return (
        <SeiteMitFlag flag={POSTHOG_FEATURE_FLAGS.SHOW_MCP_SERVER}>
            <McpGeschichte />
        </SeiteMitFlag>
    );
}
