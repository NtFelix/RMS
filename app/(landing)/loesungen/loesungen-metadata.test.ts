import { getFeatureFlagsForSEO } from '@/lib/posthog-feature-flags'
import { pageMetadata, privateNoindexMetadata } from '@/lib/seo/metadata'
import { generateMetadata as generatePrivatvermieterMetadata } from './privatvermieter/layout'
import { generateMetadata as generateKleineMittlereMetadata } from './kleine-mittlere-hausverwaltungen/layout'
import { generateMetadata as generateGrosseMetadata } from './grosse-hausverwaltungen/layout'

jest.mock('@/lib/posthog-feature-flags', () => ({
    getFeatureFlagsForSEO: jest.fn(),
}))

const mockGetFeatureFlagsForSEO = getFeatureFlagsForSEO as jest.MockedFunction<typeof getFeatureFlagsForSEO>

const LOESUNGEN_CASES = [
    {
        name: 'privatvermieter',
        generate: generatePrivatvermieterMetadata,
        expected: pageMetadata.loesungenPrivatvermieter,
    },
    {
        name: 'kleine-mittlere-hausverwaltungen',
        generate: generateKleineMittlereMetadata,
        expected: pageMetadata.loesungenKleineMittlere,
    },
    {
        name: 'grosse-hausverwaltungen',
        generate: generateGrosseMetadata,
        expected: pageMetadata.loesungenGrosse,
    },
]

describe('/loesungen/* metadata gating', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    it.each(LOESUNGEN_CASES)(
        'marks /loesungen/$name as noindex while showLoesungen is false',
        async ({ generate, expected }) => {
            mockGetFeatureFlagsForSEO.mockResolvedValue({
                showLoesungen: false,
                showProdukte: false,
                showMcpServer: false,
                showApi: false,
            })

            const metadata = await generate()

            expect(metadata.robots).toEqual(privateNoindexMetadata.robots)
            expect(metadata.alternates?.canonical).toBe(expected.alternates?.canonical)
            expect(metadata.title).toBe(expected.title)
        }
    )

    it.each(LOESUNGEN_CASES)(
        'keeps /loesungen/$name indexable when showLoesungen is true',
        async ({ generate, expected }) => {
            mockGetFeatureFlagsForSEO.mockResolvedValue({
                showLoesungen: true,
                showProdukte: false,
                showMcpServer: false,
                showApi: false,
            })

            const metadata = await generate()

            expect(metadata).toEqual(expected)
            expect(metadata.robots).toBeUndefined()
        }
    )
})
