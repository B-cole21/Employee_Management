# Slow dev server or EIO errors on drive D:

If Vite shows `EIO: i/o error, read` or the employee portal returns 500:

1. **Your D: drive may have disk errors.** Run (as Administrator):
   ```
   chkdsk D: /F
   ```
2. **Prefer developing from C:** — copy the project to `C:\Projects\Employee_Mangment` or run:
   ```
   npm run dev:local
   ```
   from the `admin` folder (syncs sources to `%LOCALAPPDATA%` and runs Vite there).

3. If `EmployeePortal.jsx` was corrupted, a repair copy was restored from a clean template.
