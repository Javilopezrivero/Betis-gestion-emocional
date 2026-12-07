# Betis Emocional

Aplicación web de reservas para sesiones individuales de acompañamiento emocional de Real Betis Academy – Sección Femenina.

## Tecnologías
- React + Vite + TypeScript
- Supabase Auth y PostgreSQL
- PWA instalable

## Puesta en marcha
1. Instala Node.js LTS.
2. Ejecuta `npm install`.
3. Copia `.env.example` a `.env.local` y añade la URL del proyecto Supabase y la clave pública anon.
4. Ejecuta en Supabase SQL Editor, por orden, `supabase/migrations/0001_betis_emocional.sql` y `0002_privacy_and_availability.sql`.
5. Ejecuta `npm run dev`.

## Configuración inicial
- La migración crea el equipo Primer Equipo Femenino.
- Crea un profesional y asígnalo a un equipo mediante `professionals` y `team_professionals`.
- Registra la cuenta administradora mediante el formulario y promuévela desde SQL Editor:
```sql
update public.profiles set status='approved', role='super_admin' where email='CORREO_ADMIN';
``
- Las altas nuevas quedan pendientes hasta aprobación.

## Estado y seguridad
Hay una primera estructura de aplicación, autenticación, agenda, reserva/cancelación y esquema de base de datos. No está lista para producción: faltan completar y probar la consola administrativa (aprobaciones, equipos y profesionales), integrar la consulta de ocupación sin identidad en la interfaz, validar todos los permisos/RLS y desplegar. No se guarda contenido de las sesiones. Nunca publiques claves privadas en el frontend.
