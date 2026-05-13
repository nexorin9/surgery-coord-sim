import { Request, Response } from 'express';
import { initDatabase } from '../../models/db';
import { loadSurgeryData, getSurgeryRecords } from '../../data/surgery_loader';
import { loadResponseStats, getAllResponseStats } from '../../data/response_stats_loader';
import path from 'path';

// POST /api/data/surgery - Upload surgery data
export async function handleUploadSurgeryData(req: Request, res: Response): Promise<void> {
  try {
    await initDatabase();

    const fileContent = req.body.content || req.body.data;
    if (!fileContent) {
      res.status(400).json({ error: 'No data provided' });
      return;
    }

    // Determine format and write to file
    let filePath: string;
    try {
      const data = typeof fileContent === 'string' ? JSON.parse(fileContent) : fileContent;

      if (Array.isArray(data)) {
        filePath = path.join(__dirname, '..', '..', '..', 'data', 'surgery_uploaded.json');
      } else {
        res.status(400).json({ error: 'Invalid data format' });
        return;
      }

      const fs = require('fs');
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2));

      // Load the data
      loadSurgeryData(filePath);
      const records = getSurgeryRecords();

      res.json({
        success: true,
        message: `Loaded ${records.length} surgery records`,
        count: records.length,
      });
    } catch (parseErr: any) {
      res.status(400).json({
        error: 'Failed to parse data',
        message: parseErr.message || String(parseErr),
      });
    }
  } catch (error: any) {
    console.error('Upload surgery data error:', error);
    res.status(500).json({
      error: 'Failed to upload surgery data',
      message: error.message || String(error),
    });
  }
}

// POST /api/data/response-stats - Upload response stats data
export async function handleUploadResponseStats(req: Request, res: Response): Promise<void> {
  try {
    await initDatabase();

    const fileContent = req.body.content || req.body.data;
    if (!fileContent) {
      res.status(400).json({ error: 'No data provided' });
      return;
    }

    try {
      const data = typeof fileContent === 'string' ? JSON.parse(fileContent) : fileContent;

      if (!Array.isArray(data)) {
        res.status(400).json({ error: 'Invalid data format' });
        return;
      }

      const filePath = path.join(__dirname, '..', '..', '..', 'data', 'response_stats_uploaded.json');
      const fs = require('fs');
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2));

      // Load the data
      await loadResponseStats(filePath);
      const stats = getAllResponseStats();

      res.json({
        success: true,
        message: `Loaded ${stats.length} response stats records`,
        count: stats.length,
      });
    } catch (parseErr: any) {
      res.status(400).json({
        error: 'Failed to parse data',
        message: parseErr.message || String(parseErr),
      });
    }
  } catch (error: any) {
    console.error('Upload response stats error:', error);
    res.status(500).json({
      error: 'Failed to upload response stats',
      message: error.message || String(error),
    });
  }
}