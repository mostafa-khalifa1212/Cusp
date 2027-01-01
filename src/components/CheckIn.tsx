'use client'
import { useEffect } from 'react'
import { CHECK, tell } from '@/lib/check'

/** On a results page: time to look for new badges. */
export function CheckIn() { useEffect(() => tell(CHECK), []); return null }
