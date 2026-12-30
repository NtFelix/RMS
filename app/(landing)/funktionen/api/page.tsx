import ApiGeschichte from '@/app/modern/components/api-geschichte';
import { SeiteMitFlag } from '@/app/modern/components/seite-mit-flag';
import { POSTHOG_FEATURE_FLAGS } from '@/lib/constants';

export default function ApiPage() {
    return (
        <SeiteMitFlag flag={POSTHOG_FEATURE_FLAGS.SHOW_API}>
            <ApiGeschichte />
        </SeiteMitFlag>
    );
}
