# Sistema de Condominios

Aplicación web para la gestión operativa y financiera de condominios. El proyecto está dividido en dos aplicaciones independientes dentro del mismo repositorio: un backend API desarrollado con NestJS y un frontend desarrollado con React + Vite.

El sistema está orientado a distintos roles de usuario:

- Superadmin
- Administrador
- Contador
- Residente

Entre las funciones principales se incluyen autenticación, administración de condominios, estructura de edificios y unidades, gestión de cuotas, pagos, deudas, comunicados, reportes y control de tasa de cambio.

## Estructura del proyecto

```text
sistema-condominio/
├── backend/    # API REST con NestJS, TypeORM y PostgreSQL
├── frontend/   # Aplicación web con React, Vite y Tailwind CSS
└── README.md
```

## Requisitos

- Node.js 18 o superior
- npm 9 o superior
- PostgreSQL 15 o superior

## Puesta en marcha

### 1. Instalar dependencias

Backend:

```bash
cd backend
npm install
```

Frontend:

```bash
cd frontend
npm install
```

### 2. Configurar variables de entorno del backend

El backend usa un archivo `.env` con parámetros de base de datos, JWT, puerto y correo SMTP.

Variables esperadas:

```env
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_DATABASE=sistema_condominio
DB_SSL=false
DB_SSL_CA=

JWT_SECRET=dev_secret_key_do_not_use_in_production
JWT_EXPIRES_IN=8h
INITIAL_ADMIN_PASSWORD=<clave-local-de-al-menos-12-caracteres>

PORT=3000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM=noreply@sistemacondominio.com
```

### 3. Ejecutar el backend

```bash
cd backend
npm run start:dev
```

API disponible en `http://localhost:3000/api`

Documentación Swagger disponible en `http://localhost:3000/api/docs`

### 4. Ejecutar el frontend

```bash
cd frontend
npm run dev
```

Aplicación disponible en `http://localhost:5173`

## Backend

La carpeta `backend/` contiene una API REST construida con NestJS. Su responsabilidad es centralizar la lógica de negocio, la autenticación y el acceso a datos.

### Stack principal

- NestJS
- TypeScript
- TypeORM
- PostgreSQL
- Passport JWT
- class-validator
- Swagger
- Nodemailer

### Organización principal

La aplicación está estructurada por módulos funcionales dentro de `src/modules/`:

- `auth`: autenticación y emisión de JWT
- `users`: gestión de usuarios y roles
- `condominiums`: administración de condominios
- `buildings`: sectores, edificios, torres y unidades
- `fees`: cuotas ordinarias y extraordinarias
- `payments`: registro e historial de pagos
- `debts`: control de deudas y moras
- `exchange-rates`: gestión de tasas de cambio
- `notices`: comunicados y registro de notificaciones
- `reports`: reportes administrativos y financieros
- `dashboard`: datos resumidos por perfil

También incluye una carpeta `src/common/` con guards, decoradores y utilidades compartidas.

### Base de datos

El backend usa PostgreSQL mediante TypeORM. La configuración se resuelve desde variables de entorno en `AppModule`, y la sincronización automática del esquema está habilitada cuando `NODE_ENV` no es `production`.

### Autenticación y seguridad

- Autenticación con JWT
- Guards por rol para restringir acceso a endpoints
- Validación global de DTOs con `ValidationPipe`
- Prefijo global `/api`
- CORS habilitado para el frontend local

### Usuario inicial

Durante el arranque, si no existe `root`, se crea como superadministrador con la clave indicada en `INITIAL_ADMIN_PASSWORD` (mínimo 12 caracteres). La clave no se imprime y no se cambia al reiniciar. En producción, `JWT_SECRET` debe tener al menos 32 caracteres y `FRONTEND_URL` debe ser el origen HTTPS exacto, sin barra final.

### Scripts disponibles

```bash
npm run build       # Compila la aplicación
npm run start       # Inicia NestJS
npm run start:dev   # Inicia en modo desarrollo con watch
npm run start:debug # Inicia en modo debug
npm run start:prod  # Ejecuta la versión compilada
npm run db:prepare  # Inicializa una base nueva si DB_INITIALIZE=true
npm run lint        # Ejecuta eslint
npm run test        # Ejecuta pruebas con jest
```

## Frontend

La carpeta `frontend/` contiene la interfaz web del sistema. Es una SPA construida con React y organizada por páginas según el rol del usuario autenticado.

### Stack principal

- React 18
- TypeScript
- Vite
- React Router DOM
- Axios
- React Hook Form
- Zod
- Tailwind CSS
- Recharts

### Organización principal

La aplicación está estructurada en `src/` con estas áreas relevantes:

- `api/`: clientes HTTP por módulo
- `components/`: componentes reutilizables y layout
- `contexts/`: contexto de autenticación
- `pages/`: vistas por rol (`superadmin`, `admin`, `accountant`, `resident`)
- `types/`: definiciones TypeScript compartidas
- `utils/`: utilidades de apoyo

### Rutas y experiencia por rol

El frontend define rutas protegidas y redirecciones automáticas según el rol autenticado:

- `superadmin` accede al panel de condominios y usuarios globales
- `admin` accede a estructura, cuotas, pagos, deudas, comunicados y reportes
- `accountant` accede a tipo de cambio y estado de cuenta global
- `resident` accede a su panel, comunicados y perfil

### Comunicación con el backend

Vite está configurado para trabajar en desarrollo con un proxy hacia el backend:

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:3000`
- Proxy de `/api` hacia `http://localhost:3000`

Esto permite consumir la API desde el navegador sin ajustar CORS manualmente para cada petición local.

Para un frontend publicado en otro origen, definir `VITE_API_URL` durante la compilación, incluyendo `/api`. No colocar secretos en variables `VITE_`: se incorporan al código público del navegador.

## Demostración en Railway

Usar únicamente datos ficticios. El plan gratuito puede suspender servicios y no ofrece las garantías de un entorno de producción; las alertas de dependencias y los demás permisos de la aplicación requieren revisión antes de exponerla.

1. Crear un proyecto en Railway con PostgreSQL, un servicio para el backend y un **Website estático** para el frontend, conectados al mismo repositorio y a esta rama.
2. En PostgreSQL mantener la conexión privada. En el backend, con raíz `backend`, configurar `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD` y `DB_DATABASE` con referencias a `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD` y `PGDATABASE` del servicio PostgreSQL. Por ejemplo, si el servicio se llama `Postgres`, usar `DB_HOST=${{Postgres.PGHOST}}`; repetir para las demás variables con su nombre correspondiente.
3. En el backend configurar `NODE_ENV=production`, `JWT_SECRET` aleatorio y único de al menos 32 caracteres, `FRONTEND_URL` con el origen HTTPS exacto del Website e `INITIAL_ADMIN_PASSWORD` con una clave única de al menos 12 caracteres. Railway proporciona `PORT`.
4. Para la **primera ejecución sobre una base vacía**, configurar `DB_INITIALIZE=true`, `SEED_DEMO_DATA=true` y `DEMO_USER_PASSWORD` con otra clave única de al menos 12 caracteres. El seed crea `admin-demo`, `contador-demo` y `residente-demo` con esta misma clave, y datos ficticios. Proteger estas credenciales y cambiarlas antes de compartir el acceso.
5. Backend: comando de compilación `npm ci && npm run build`; comando de inicio `npm run db:prepare && npm run start:prod`. La preparación crea el esquema solo si la base está vacía, marca el resultado y ejecuta el seed una vez. Si una inicialización falla a medias, se detiene: revisar la base y sus respaldos antes de actuar; no borrar datos existentes automáticamente.
6. Frontend: raíz `frontend`, compilación `npm ci && npm run build`, directorio de salida `dist`, sin comando de inicio. Generar el dominio público del backend y configurar `VITE_API_URL=https://<dominio-backend>/api` antes de compilar. El archivo `_redirects` reescribe las rutas de la SPA a `index.html`; Railway también permite configurar `index.html` como fallback.
7. Tras comprobar el inicio de sesión y los datos, establecer tanto `DB_INITIALIZE` como `SEED_DEMO_DATA` en `false` y aplicar los cambios. La base queda persistida; las claves iniciales no se vuelven a aplicar en reinicios.

`db:prepare` es una inicialización única basada en las entidades actuales, **no un sistema de migraciones**. No actualiza un esquema ya inicializado; para cambios posteriores hay que crear y aplicar migraciones versionadas. No ejecutar este procedimiento contra una base existente sin un plan de migración y respaldo.

### Conexión segura a Supabase

Para un backend persistente conectado desde una red IPv4, obtener en Supabase **Connect → Session pooler** y configurar `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD` y `DB_DATABASE` con esos datos. El usuario del pooler incluye la referencia del proyecto; no usar la conexión de modo transacción para `db:prepare`, que utiliza un bloqueo de sesión.

Descargar el certificado raíz desde **Database → Settings** en Supabase. Configurar `DB_SSL=true` y `DB_SSL_CA` con el contenido PEM completo del certificado, incluidos los saltos de línea, como variable de entorno del backend. La conexión verifica el certificado y el nombre del servidor; si la configuración es inválida o no coincide, falla. No usar `rejectUnauthorized=false`. La contraseña debe permanecer secreta y nunca debe colocarse en el frontend ni en Git.

Si solo el backend accede a PostgreSQL, desactivar **Enable Data API** en Supabase y verificar los permisos antes de crear tablas. La inicialización contra Supabase y el despliegue en Render requieren pruebas específicas; no asumir que la guía de Railway ya los cubre.

### Autenticación en cliente

El contexto de autenticación almacena el token y los datos del usuario en `localStorage` usando:

- `access_token`
- `user`

Con esto se mantiene la sesión entre recargas del navegador.

### Scripts disponibles

```bash
npm run dev     # Inicia Vite en desarrollo
npm run build   # Compila TypeScript y genera el build de producción
npm run preview # Sirve el build generado
npm run lint    # Ejecuta eslint sobre src
```

## Flujo general del sistema

1. Un usuario inicia sesión desde el frontend.
2. El backend valida credenciales y devuelve un JWT.
3. El frontend guarda el token y habilita las rutas según el rol.
4. Los módulos del backend exponen endpoints para cuotas, pagos, deudas, reportes y comunicados.
5. El frontend consume esos endpoints por medio de clientes Axios segmentados por dominio.

## Notas de desarrollo

- El proyecto está preparado para desarrollo local desacoplado entre frontend y backend.
- El backend publica documentación Swagger automáticamente.
- El archivo `.env` del backend contiene datos sensibles y no debe versionarse.
- Antes de desplegar en producción deben revisarse credenciales, CORS, sincronización de TypeORM y secretos JWT.