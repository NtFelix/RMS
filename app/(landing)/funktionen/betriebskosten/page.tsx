import { Metadata } from 'next'
import { pageMetadata } from '@/lib/seo/metadata'
import BetriebskostenGeschichte from '@/app/modern/components/betriebskosten-geschichte'

export const metadata: Metadata = pageMetadata.funktionenBetriebskosten

export default function Page() {
  return <BetriebskostenGeschichte />
}
