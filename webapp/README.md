# Kora, la app

Control de acceso por QR para fraccionamientos y condominios. Una sola entrada (`/`) lleva a cada quien a su panel:

| Ruta | Para quién |
|---|---|
| `/residente` | Una cuenta por casa. Crea pases y los manda por WhatsApp |
| `/seguridad` | La caseta. Escanea, funciona sin internet |
| `/admin` | La administración. Casas, historial, guardias, resumen |
| `/kora` | Kora Central: tú, tu socio y tu equipo. Alta, plan, enlaces, pausa, cambio de administrador, baja y equipo con permisos. No muestra residentes ni visitas |
| `/guia` | Residentes, sin contraseña y sin enlaces desde fuera: cómo se usa y cómo ponerla en el celular. Va en el mensaje de invitación |
| `/caseta#…` | Enlace de un solo uso (24 h) que conecta el dispositivo de la caseta, sin contraseña ni panel de administración |
| `/activar#…` | Enlace de un solo uso para crear contraseña |

## Reglas que no se rompen
- **Sencillez primero.** Pase nuevo en menos de 30 segundos, frecuente en 2 toques, un botón grande en la caseta.
- **Diseño:** la base de Kordanza. Onest solo en títulos y cifras, letra del sistema en el resto, tarjetas de 24 px, vidrio (Liquid Glass) solo en barras que flotan. Nada que se toque mide menos de 44 px. Claro y oscuro.
- **La visita no hace nada.** Recibe su pase como una sola imagen y la muestra. Sin enlaces, cuentas ni pasos.
- **Un color por boleto:** verde visita, azul proveedor, naranja personal de casa.
- **El guardia toca una vez.** Al salir verde, la entrada se guarda sola; si no lo deja pasar, "No dejar pasar" la corrige.
- **La caseta trabaja sin internet.** Verifica la firma del QR en el dispositivo y guarda los registros hasta que vuelve la conexión.
- **Cada fraccionamiento ve solo lo suyo.** Lo garantiza la base (RLS), no la pantalla.
- La llave del navegador es la *publicable*. La `service_role` nunca se sube ni se usa fuera de la función `kora`.
- Cambios de base: agrega un archivo en `supabase/migrations`, nunca edites los anteriores.
- Los datos personales se borran a los 90 días.

## Trabajar
```
npm ci
npm run test:todo   # reglas, permisos y todos los paneles como persona real. Usa una base temporal, nunca la de verdad
npm run dev         # necesita .env.local, ver .env.example
```
Las capturas quedan en `test/e2e/salida`. Nada se publica si `test:todo` marca una falla. Necesita Postgres 16, ffmpeg y Playwright.

## Alta de un fraccionamiento
En `/kora`, botón "Nuevo". Al equipo se le da acceso en `/kora`, botón "Equipo". Solo el primer dueño se crea en el editor SQL de Supabase:
```sql
select private.invitar_kora('nombre');
```
Esa persona entra a `/activar#codigo` (vence en 7 días) y crea su contraseña. Es la cuenta más delicada: dásela solo a los socios.
