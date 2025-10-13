// src/schema.ts
/**
 * ===================== ESQUEMA ESPERADO DA API =====================
 * GET {apiEndpoint} -> JSON:
 * {
 *   motors: { id:number, velocity:number, temperature:number }[],
 *   pallets: {
 *     id:number,
 *     score:number,                     // 0-100
 *     problems:string[],                // vindo da IA
 *     timestamp:string|number
 *   }[],
 *   historicalData?: {
 *     timestamps?: string[],
 *     ticks?: string[]|number[],
 *     pessimo:number[], ruim:number[], bom:number[], otimo:number[]
 *   },
 *   // 🔽 NOVO
 *   hardware?: {
 *     platform?: { angleX?:number, angleY?:number, vibration?:number }, // graus / %
 *     loads?:    { q1?:number, q2?:number, q3?:number, q4?:number }     // kg ou N
 *   },
 *   ai?: {
 *     alerts?: { id:string|number, text:string, level?:'info'|'warn'|'crit', time?:string|number }[],
 *     notes?: string[],
 *     recommendations?: string[]
 *   },
 *   vision?: {
 *     streamUrl?: string,  // opcional (RTSP/HTTP/MJPEG)
 *     imageUrl?:  string,  // opcional (frame estático)
 *     quadrants?: { q1?:number, q2?:number, q3?:number, q4?:number }, // peso por quadrante
 *     lastAt?: string|number
 *   },
 *   notifications?: { id:number|string, text:string, read?:boolean, time:string|number }[]
 * }
 * ===================================================================
 */

export interface MotorDTO {
  id: number;            // 1..3
  velocity: number;      // RPM
  temperature: number;   // °C
}

export interface PalletDTO {
  id: number;            // inteiro
  score: number;         // 0..100
  problems: string[];    // lista de textos
  timestamp: string;     // ISO string (ex.: "2025-01-15T12:34:56Z")
}

export interface HistoricalDTO {
  timestamps?: string[]; // versão 1 (labels prontas)
  ticks?: string[];      // versão 2 (ISO strings)
  pessimo: number[];
  ruim: number[];
  bom: number[];
  otimo: number[];
}

export interface NotificationDTO {
  id: string | number;
  text: string;
  read: boolean;
  time: string;          // ISO
}

export interface JASSPayload {
  motors: MotorDTO[];
  pallets: PalletDTO[];
  historical: HistoricalDTO;
  notifications?: NotificationDTO[];
}
