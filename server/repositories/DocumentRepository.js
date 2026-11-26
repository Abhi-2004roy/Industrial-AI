import Document from '../models/Document.js'
import BaseRepository from './BaseRepository.js'

class DocumentRepository extends BaseRepository {
  constructor() {
    super(Document)
  }

  async findByCompany(companyId, options = {}) {
    return this.findAll({ company: companyId }, options)
  }
}

export default new DocumentRepository()
