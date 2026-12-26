import { Metadata } from 'next'
import { pageMetadata } from '@/lib/seo/metadata'
import { HomePageJsonLd } from '@/components/seo/json-ld'
import LandingPage from './landing-content'

export const metadata: Metadata = pageMetadata.home

export default function Page() {
  return (
    <>
      <HomePageJsonLd />
      <LandingPage />
    </>
  )
}
