const { Router } = require('express');
const auth = require('../middleware/auth');
const ctrl = require('../controllers/categoryController');

const router = Router();

router.get('/search', ctrl.search);
router.get('/:id', ctrl.getById);
router.post('/', auth, ctrl.create);
router.put('/:id', auth, ctrl.update);
router.delete('/:id', auth, ctrl.remove);

module.exports = router;
