import Company from '../models/Company.js';
import BaseRepository from './BaseRepository.js';

class CompanyRepository extends BaseRepository {
  constructor() {
    super(Company);
  }

  async findByInviteCode(inviteCode) {
    if (!inviteCode) return null;
    return await Company.findOne({ inviteCode: String(inviteCode).trim().toUpperCase() });
  }

  async findByNormalizedName(normalizedName) {
    if (!normalizedName) return null;
    return await Company.findOne({ normalizedName: String(normalizedName).trim().toLowerCase() });
  }
}

export default new CompanyRepository();
