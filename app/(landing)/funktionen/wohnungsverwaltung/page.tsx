import { Metadata } from 'next'
import { pageMetadata } from '@/lib/seo/metadata'
import WohnungsGeschichte from '@/app/modern/components/wohnungs-geschichte'

export const metadata: Metadata = pageMetadata.funktionenWohnungsverwaltung

export default function Page() {
  return <WohnungsGeschichte />
}
