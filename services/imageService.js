const mongoose = require('mongoose');
const { ApiError } = require('../utils/http');

const BUCKET = 'adImages';
const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: BUCKET });

/** Reads the real type from the file's first bytes. The name and Content-Type come from the client, so they prove nothing. */
const sniffImageType = (buffer) => {
    if (buffer.length < 12) return null;
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
    if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
    if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
    return null;
};

/**
 * Stores photos in GridFS and returns their URLs. They live in the database because
 * free hosts wipe the local disk on every deploy.
 */
const saveImages = async (files = []) => {
    const checked = files.map((file) => ({ file, contentType: sniffImageType(file.buffer) }));
    if (checked.some(({ contentType }) => !contentType)) {
        throw new ApiError(400, 'Photos must be JPEG, PNG or WebP files');
    }
    return Promise.all(checked.map(({ file, contentType }) => new Promise((resolve, reject) => {
        const upload = bucket().openUploadStream('photo', { metadata: { contentType } });
        upload.on('error', reject);
        upload.on('finish', () => resolve(`/api/images/${upload.id}`));
        upload.end(file.buffer);
    })));
};

const findImage = async (id) => {
    const [file] = await bucket().find({ _id: new mongoose.Types.ObjectId(id) }).toArray();
    if (!file) throw new ApiError(404, 'Photo not found');
    return { contentType: file.metadata.contentType, length: file.length, stream: bucket().openDownloadStream(file._id) };
};

module.exports = { saveImages, findImage, sniffImageType };
