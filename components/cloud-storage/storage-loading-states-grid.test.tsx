import { render } from '@testing-library/react'
import { FileGridSkeleton } from '@/components/cloud-storage/storage-loading-states'

describe('FileGridSkeleton (Kachelansicht)', () => {
  it('uses the grid columns of the loaded folder', () => {
    const { container } = render(<FileGridSkeleton count={3} />)

    expect(container.firstElementChild).toHaveClass('grid-cols-2', 'sm:grid-cols-3', 'md:grid-cols-4', 'xl:grid-cols-6', '2xl:grid-cols-8', 'gap-4')
    expect(container.firstElementChild!.children).toHaveLength(3)
  })

  it('has the rows of the real card: name 17.5 px, subtitle 16 px, badge row 24 px (168 px card)', () => {
    const { container } = render(<FileGridSkeleton count={1} />)

    // Measured: the real card has 66 px of content under the 56 px icon (a skeleton with 72 px moved the rows below by 6 px)
    const content = container.querySelector('.w-full.space-y-1') as HTMLElement
    expect(content.children).toHaveLength(3)
    expect(content.children[0]).toHaveClass('h-[17.5px]')
    expect(content.children[1]).toHaveClass('h-4')
    expect(content.children[2]).toHaveClass('h-6')
  })
})
