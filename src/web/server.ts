import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import { handleSimulate, handleSimulateInfo } from './routes/simulate';
import { handleLeaderboard, handleLeaderboardHistory } from './routes/leaderboard';
import { handleGetDepartments, handleGetDepartmentById } from './routes/departments';
import { handleGetSeasons, handleCreateSeason, handleDeleteSeason } from './routes/seasons';
import { handleUploadSurgeryData, handleUploadResponseStats } from './routes/data';
import { handleExportLeaderboard, handleExportSimulation } from './routes/export';

export function createApp(): Express {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Static files from public directory
  const publicPath = path.join(__dirname, '..', '..', 'public');
  app.use(express.static(publicPath));

  // Health check endpoint
  app.get('/api/health', (req: Request, res: Response) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // API Routes
  app.get('/api/simulate', handleSimulateInfo);
  app.post('/api/simulate', handleSimulate);
  app.get('/api/leaderboard', handleLeaderboard);
  app.get('/api/leaderboard/history', handleLeaderboardHistory);
  app.get('/api/departments', handleGetDepartments);
  app.get('/api/departments/:id', handleGetDepartmentById);

  app.get('/api/seasons', handleGetSeasons);
  app.post('/api/seasons', handleCreateSeason);
  app.delete('/api/seasons/:id', handleDeleteSeason);

  // Data management
  app.post('/api/data/surgery', handleUploadSurgeryData);
  app.post('/api/data/response-stats', handleUploadResponseStats);

  // Export
  app.get('/api/export/leaderboard', handleExportLeaderboard);
  app.get('/api/export/simulation', handleExportSimulation);

  // Catch-all for API 404
  app.use('/api/*', (req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Error handling middleware
  app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    console.error('Server error:', err);
    res.status(500).json({ error: 'Internal server error', message: err.message });
  });

  return app;
}

export async function startServer(port: number = 3000): Promise<Express> {
  const app = createApp();

  return new Promise((resolve) => {
    app.listen(port, () => {
      console.log(`Server running at http://localhost:${port}`);
      resolve(app);
    });
  });
}

// Start server if run directly
if (require.main === module) {
  startServer().catch(console.error);
}