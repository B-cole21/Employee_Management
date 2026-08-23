'use strict';

/**
 * FaceVerifyService
 *
 * Server-side face verification using @vladmandic/face-api with canvas.
 * Models are loaded once on first use (lazy init).
 *
 * Falls back gracefully if models are not yet downloaded — returns
 * { verified: false, score: 0, error: 'Models not loaded' } so the
 * frontend can fall back to client-side verification.
 */

const path = require('path');

let faceapi = null;
let modelsLoaded = false;
let loadError = null;

const MODELS_PATH = path.join(__dirname, '../../models');
const THRESHOLD = 0.55; // euclidean distance threshold (lower = stricter)
const MIN_DETECTION_SCORE = 0.5; // minimum face detection confidence

async function loadModels() {
  if (modelsLoaded) return true;
  if (loadError) return false;
  try {
    const fa = require('@vladmandic/face-api');
    const canvas = require('canvas');
    // Patch environment for node
    const { Canvas, Image, ImageData } = canvas;
    fa.env.monkeyPatch({ Canvas, Image, ImageData });
    faceapi = fa;

    await fa.nets.tinyFaceDetector.loadFromDisk(MODELS_PATH);
    await fa.nets.faceLandmark68Net.loadFromDisk(MODELS_PATH);
    await fa.nets.faceRecognitionNet.loadFromDisk(MODELS_PATH);

    modelsLoaded = true;
    console.log('[FaceVerify] Models loaded successfully');
    return true;
  } catch (err) {
    loadError = err.message;
    console.warn('[FaceVerify] Could not load models:', err.message);
    return false;
  }
}

/**
 * Compare a base64 face image against a stored avatar buffer.
 * @param {string} base64Image - base64 encoded image (with or without data: prefix)
 * @param {Buffer} avatarBuffer - raw image buffer from DB
 * @param {string} avatarMime   - mime type of stored avatar
 * @param {number} threshold    - optional override threshold
 * @returns {{ verified: boolean, score: number, error?: string }}
 */
async function verifyFace(base64Image, avatarBuffer, avatarMime, threshold) {
  const { serverFaceVerify } = require('../../config');
  if (!serverFaceVerify) {
    return { verified: false, score: 0, error: 'Server face verify disabled', fallback: true };
  }
  const ok = await loadModels();
  if (!ok) {
    return { verified: false, score: 0, error: 'Face recognition models not available on server' };
  }

  const canvas = require('canvas');
  const { loadImage } = canvas;
  const opts = new faceapi.TinyFaceDetectorOptions();
  const dist = threshold ?? THRESHOLD;

  try {
    // Load stored avatar
    const storedImg = await loadImage(avatarBuffer);
    const storedResult = await faceapi
      .detectSingleFace(storedImg, opts)
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (!storedResult) {
      return { verified: false, score: 0, error: 'No face detected in stored avatar' };
    }
    if (storedResult.score < MIN_DETECTION_SCORE) {
      return { verified: false, score: 0, error: 'Stored face photo quality too low. Please re-enroll.' };
    }

    // Load submitted image
    const raw = base64Image.replace(/^data:[^;]+;base64,/, '');
    const buf = Buffer.from(raw, 'base64');
    const liveImg = await loadImage(buf);
    const liveResult = await faceapi
      .detectSingleFace(liveImg, opts)
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (!liveResult) {
      return { verified: false, score: 0, error: 'No face detected in submitted image' };
    }
    if (liveResult.score < MIN_DETECTION_SCORE) {
      return { verified: false, score: 0, error: 'Captured face quality too low. Please try again with better lighting.' };
    }

    const distance = faceapi.euclideanDistance(storedResult.descriptor, liveResult.descriptor);
    const score = Math.max(0, Math.round((1 - distance) * 100) / 100);
    const verified = distance <= dist;

    return { verified, score, distance };
  } catch (err) {
    console.error('[FaceVerify] Error during comparison:', err.message);
    return { verified: false, score: 0, error: err.message };
  }
}

module.exports = { verifyFace, loadModels };
