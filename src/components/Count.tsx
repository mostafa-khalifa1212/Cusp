'use client'
import Counter from './reactbits/Counter'

/** A number that rolls into place. It takes its size and colour from the text around it. */
export const Count = ({ value, suffix }: { value: number; suffix?: string }) => <Counter value={value} suffix={suffix} fontSize="1em" fontWeight={800} textColor="currentColor" padding={0} />
