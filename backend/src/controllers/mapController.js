const db = require('../config/db');
const awsService = require('../services/awsService');
const QRCode = require('qrcode');
const fs = require('fs');
const path = require('path');

const publicMapDirectory = path.resolve(__dirname, '../../../frontend/public/assets/maps');

function isBundledMapAvailable(mapUrl) {
  const match = typeof mapUrl === 'string' && mapUrl.match(/^\/assets\/maps\/([^/?#]+)$/);
  if (!match) return true;

  let fileName;
  try {
    fileName = decodeURIComponent(match[1]);
  } catch (error) {
    return false;
  }
  const filePath = path.resolve(publicMapDirectory, fileName);
  return filePath.startsWith(`${publicMapDirectory}${path.sep}`) && fs.existsSync(filePath);
}

exports.getLocationQr = async (req, res) => {
  try {
    const { id } = req.params;
    if (!/^[a-zA-Z0-9._-]{1,100}$/.test(id)) {
      return res.status(400).json({ error: 'Invalid campus location ID.' });
    }

    const node = await db.getNodeById(id);
    if (!node) return res.status(404).json({ error: 'Campus location not found.' });

    const image = await QRCode.toBuffer(`CAMPUSNAV:LOCATION:${node.id}`, {
      type: 'png',
      errorCorrectionLevel: 'M',
      width: 360,
      margin: 2
    });
    res.type('png');
    res.set('Content-Disposition', `inline; filename="campusnav-${id}.png"`);
    return res.send(image);
  } catch (error) {
    console.error('Location QR generation error:', error);
    return res.status(500).json({ error: 'Failed to generate location QR code.' });
  }
};

exports.getQrRecordQr = async (req, res) => {
  try {
    const { id } = req.params;
    if (!/^[a-zA-Z0-9._-]{1,100}$/.test(id)) {
      return res.status(400).json({ error: 'Invalid QR location record ID.' });
    }
    const record = await db.getQrLocationById(id);
    if (!record) return res.status(404).json({ error: 'QR location record not found.' });
    const node = await db.getNodeById(record.node_id);
    if (!node) return res.status(404).json({ error: 'The QR location no longer has a route node.' });
    const image = await QRCode.toBuffer(`CAMPUSNAV:QR:${record.id}:${node.id}`, {
      type: 'png',
      errorCorrectionLevel: 'M',
      width: 360,
      margin: 2
    });
    res.type('png');
    res.set('Content-Disposition', `inline; filename="campusnav-${id}.png"`);
    return res.send(image);
  } catch (error) {
    console.error('QR location record generation error:', error);
    return res.status(500).json({ error: 'Failed to generate QR location record image.' });
  }
};

exports.getBlocks = async (req, res) => {
  try {
    const blocks = await db.getBlocks();
    res.json(blocks);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch campus blocks.' });
  }
};

exports.getFloors = async (req, res) => {
  try {
    const { blockId } = req.query;
    const floors = await db.getFloors(blockId);

    const floorsWithMapUrls = await Promise.all(
      floors.map(async (floor) => {
        let key = floor.map_image_key;

        // Support existing S3 URLs saved before this update
        if (!key && /^https?:\/\//i.test(floor.map_image_url || '')) {
          try {
            const parsedUrl = new URL(floor.map_image_url);
            const bucket = process.env.CAMPUSNAV_S3_BUCKET;

            if (bucket && parsedUrl.hostname.startsWith(`${bucket}.s3.`)) {
              key = decodeURIComponent(parsedUrl.pathname.slice(1));
            }
          } catch (error) {
            console.error('Invalid floor plan URL:', error.message);
          }
        }

        if (key) {
          if (!process.env.CAMPUSNAV_S3_BUCKET) {
            return {
              ...floor,
              map_image_url: '',
              map_image_error: 'S3 storage is not configured for this floor plan.'
            };
          }
          try {
            const signedUrl = await awsService.getFloorPlanUrl(key);
            return { ...floor, map_image_url: signedUrl, map_image_error: null };
          } catch (error) {
            console.error(`Could not sign floor plan URL for floor ${floor.id}:`, error);
            return {
              ...floor,
              map_image_url: '',
              map_image_error: 'The stored floor plan could not be reached. Check S3 permissions and the object key.'
            };
          }
        }

        if (!isBundledMapAvailable(floor.map_image_url)) {
          return {
            ...floor,
            map_image_url: '',
            map_image_error: 'The configured floor-plan file is missing from the application assets.'
          };
        }

        return { ...floor, map_image_error: null };
      })
    );

    res.json(floorsWithMapUrls);
  } catch (error) {
    console.error('Fetch floors error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch floors.' });
  }
};

exports.getNodes = async (req, res) => {
  try {
    const { floorId, blockId } = req.query;
    const nodes = await db.getNodes(floorId, blockId);
    res.json(nodes);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch nodes.' });
  }
};

exports.getEdges = async (req, res) => {
  try {
    const { floorId } = req.query;
    const edges = await db.getEdges(floorId);
    res.json(edges);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch graph edges.' });
  }
};

exports.searchLocations = async (req, res) => {
  try {
    const { q, type } = req.query;
    const nodes = await db.getNodes();

    if (!q || q.trim() === '') {
      return res.json(nodes.slice(0, 20));
    }

    const query = q.toLowerCase().trim();
    const results = nodes.filter(node => {
      const matchName = node.name.toLowerCase().includes(query);
      const matchCode = (node.code || '').toLowerCase().includes(query);
      const matchDesc = (node.description || '').toLowerCase().includes(query);
      const matchFac = (node.facility_type || '').toLowerCase().includes(query);
      const matchType = (node.type || '').toLowerCase().includes(query);

      const matchesQuery = matchName || matchCode || matchDesc || matchFac || matchType;
      if (type) {
        return matchesQuery && (node.type === type || node.facility_type === type);
      }
      return matchesQuery;
    });

    res.json(results);
  } catch (error) {
    res.status(500).json({ error: 'Failed to search locations.' });
  }
};
