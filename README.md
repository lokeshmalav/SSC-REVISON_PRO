# SSC RevisionOS

1. MongoDB Atlas: create a free cluster and database user, allow network access for Render (0.0.0.0/0 is simplest; use a strong password), copy the connection string.
2. GitHub: create a repository and upload the *contents* of this folder.
3. Render (backend): New > Web Service > your repo. Root directory `backend`, build `npm install`, start `npm start`.
   Environment: `MONGODB_URI`, `JWT_SECRET` (long random text).
4. Vercel (frontend): Add New > Project > your repo. Root directory `frontend`, framework Vite.
   Environment: `VITE_API_URL` = your Render URL (no trailing slash).
5. On Render, add `CORS_ORIGIN` = your Vercel URL (no trailing slash) and redeploy.
