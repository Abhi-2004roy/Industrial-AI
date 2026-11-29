import { Lock } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { useThemeContext } from '@/context/ThemeContext'

export function RestrictedAccess({ title = 'Restricted Access', message }) {
  const { isDark } = useThemeContext()

  return (
    <div className="flex items-center justify-center py-16">
      <Card className={`max-w-md w-full ${isDark ? 'bg-slate-800 border-slate-700' : ''}`}>
        <CardContent className="flex flex-col items-center text-center pt-8 pb-8">
          <span className={`mb-4 flex h-14 w-14 items-center justify-center rounded-full ${isDark ? 'bg-slate-700' : 'bg-muted/20'}`}>
            <Lock className={`h-7 w-7 ${isDark ? 'text-slate-300' : 'text-muted'}`} />
          </span>
          <h2 className={`text-lg font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>{title}</h2>
          <p className={`mt-2 text-sm ${isDark ? 'text-slate-400' : 'text-muted'}`}>{message}</p>
        </CardContent>
      </Card>
    </div>
  )
}
