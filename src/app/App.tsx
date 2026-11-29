import { BrowserRouter } from 'react-router-dom'
import { AuthProvider, useAuth } from '../platform/auth/AuthProvider.tsx'
import { useEffect } from 'react'
import { useAppearance } from './appearance.ts'
import { brandModeSnapshot, isBrandMode, setBrandMode } from '../platform/layout/brandMode.ts'
import { AppRoutes } from './routes.tsx'

function AppearanceSync() {
  const { profile } = useAuth()
  useAppearance(profile?.palette, profile?.appearance)
  // 계정의 로고 표시 방식을 헤더에 반영한다(기기 사본도 함께 갱신)
  const brandMode = profile?.brand_mode
  useEffect(() => {
    if (isBrandMode(brandMode) && brandMode !== brandModeSnapshot()) setBrandMode(brandMode)
  }, [brandMode])
  return null
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppearanceSync />
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
